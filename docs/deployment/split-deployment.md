# 分離デプロイ — Vercel フロント + VPS バックエンド（公開構成）

> **決定（2026-12）: Vercel は最終的なデプロイ構成に含めない。**
> 本番は **Backend = VPS（Docker Compose ＋ Caddy）／ アプリ = EAS Build → App Store** のみ。
> Web 版は公開しない（[implementation-checklist.md](../development/implementation-checklist.md)）。
>
> この文書で今も有効なのは **§2（API の公開、特に案 C と C-6 本番チェックリスト）・§4（EAS ビルド）・
> §5（バックエンド調整）・§6・§7（ランブックの API / EAS 部分）**。
> **§3「フロントを Vercel に出す」と、Vercel / CORS / ブラウザ固有の記述は参考情報（不採用）**。
> `mobile/vercel.json` は過去の構成案の名残で、本番では使わない。
> 全体像は [build-ecosystem.md](../development/build-ecosystem.md)。

一般ユーザーが **Tailscale に入らずに** Web / ネイティブアプリから API を使えるようにするための構成。
**本番として常時公開する前に
§2「C-6」の本番チェックリストを必ず満たす**こと。

前提の VPS 手順は [setup.md「本番デプロイ（VPS）」](../development/setup.md#本番デプロイvps) に
あるので、ここでは **差分（公開・分離）だけ** を書く。Google 連携を使う場合は
[google-integration.md](../design/google-integration.md) も参照。

---

## 0. 結論（実現可能か）

**可能。標準的な構成で、追加コストは基本 $0。** 制約は 3 つだけ:

| 制約 | 対応 |
| --- | --- |
| Web ページが `https` なら WebSocket も `wss` 必須（mixed content 不可） | API を HTTPS で公開する（下の 3 案いずれも HTTPS） |
| `EXPO_PUBLIC_API_URL` は**ビルド時に焼き込まれる** | Vercel のビルド環境変数で設定（`.env` は読まれない） |
| 8GB では `gemma4:e2b`（〜7GB）は載らない | `OLLAMA_MODEL=gemma3:1b` にする、または Ollama を止めて定型文フォールバック |

Tailscale はそのまま **運用（SSH / DB 管理）専用**に残す。ユーザーのトラフィックは
別経路（下記）で公開する。

---

## 1. 目標アーキテクチャ

```text
                 ┌───────────────────────────┐
  ユーザーのブラウザ ──https──▶│  Vercel (静的 SPA)      │  例: https://team-nap.example
                 │  expo export -p web → dist │
                 └────────────┬──────────────┘
                              │ https / wss   （EXPO_PUBLIC_API_URL）
                              ▼
                 ┌───────────────────────────┐
                 │  公開エンドポイント        │  例: https://api.example
                 │  Cloudflare Tunnel /       │
                 │  Tailscale Funnel / Caddy  │
                 └────────────┬──────────────┘
                              │ localhost / compose network
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
  ┌───────────┐        ┌───────────┐         ┌───────────┐
  │ Backend   │──────▶ │ Postgres  │         │ Ollama    │
  │ :3000     │        │ :5432     │         │ :11434    │
  │ (Docker)  │        │ (Docker)  │         │ gemma3:1b │
  └───────────┘        └───────────┘         └───────────┘
        ▲
        │ Tailscale（SSH / 管理のみ・非公開）
   開発者マシン
```

- **Vercel** = 静的ファイル配信のみ。ロジックは無い（Expo Web は SPA）。
- **公開エンドポイント** = VPS 上の Backend `:3000` を外に出す層。3 案から 1 つ。
- **Postgres / Ollama は絶対に公開しない。** 公開層が触るのは `:3000` だけ。

---

## 2. API を公開する（3 案）

現状 Tailscale 経由でしか届かないので、ここが実質の作業。おすすめ順。

### 案 A（推奨）Cloudflare Tunnel — 独自ドメイン + 受信ポート開放なし

VPS から Cloudflare へ**外向き**トンネルを張るだけ。VPS の IP は隠れ、
ファイアウォールの受信穴を開けない。無料。WebSocket は素通し。

必要なもの: Cloudflare アカウントに登録したドメイン（無料プランで可）。

```bash
# VPS 上
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 \
  -o /usr/local/bin/cloudflared && chmod +x /usr/local/bin/cloudflared

cloudflared tunnel login                       # ブラウザで承認
cloudflared tunnel create teamnap-api          # 認証情報 JSON が ~/.cloudflared に
cloudflared tunnel route dns teamnap-api api.example.com
```

`~/.cloudflared/config.yml`:

```yaml
tunnel: teamnap-api
credentials-file: /root/.cloudflared/<TUNNEL_ID>.json
ingress:
  - hostname: api.example.com
    service: http://localhost:3000      # cloudflared を compose に入れるなら http://backend:3000
  - service: http_status:404
```

常駐（systemd）:

```bash
cloudflared service install
systemctl enable --now cloudflared
journalctl -u cloudflared -f            # ログ
```

compose に同居させる場合（`ports:` 公開を全部消せる）:

```yaml
# compose.override.yaml
services:
  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel run
    restart: unless-stopped
    volumes:
      - ~/.cloudflared:/etc/cloudflared:ro
    depends_on: [backend]
```

- WebSocket（`/api/v1/realtime`）はそのまま通る。追加設定不要。
- Cloudflare の「WebSockets」設定が ON になっていること（既定 ON）。

### 案 B（最小手数）Tailscale Funnel — 自前ドメイン不要・HTTPS 自動

Tailnet のノードの 1 ポートをそのまま公開。証明書は Tailscale が自動発行。
ホスト名は `https://<node>.<tailnet>.ts.net` 固定（ユーザーからは直接見えないので可）。

```bash
# tailnet の管理コンソール（Access controls）で Funnel を許可:
#   "nodeAttrs": [{ "target": ["tag:server"], "attr": ["funnel"] }]
tailscale funnel 3000                   # :3000 を https で公開
tailscale funnel status                 # 公開 URL を確認
```

- 独自ドメインは付かない（フロントのビルド変数に URL を入れるだけなので実害なし）。
- 少人数のデモ・社内テストには十分。**本番（常時公開・大量アクセス）には使わない**（案 A か案 C を使う）。
- 停止: `tailscale funnel reset`。

### 案 C VPS に直接つなぐ（Caddy + 443 開放）

トンネルを使わず、**VPS の IP に直接** ドメインを向けて 80/443 を開ける。
Caddy が Let's Encrypt 証明書を自動取得・更新し、`:3000` にプロキシする
（WebSocket も自動）。リポジトリに設定一式を用意済み → [`deploy/`](../../deploy)。

**必要なもの**: `API_DOMAIN`（例 `api.example.com`）の A レコードを VPS の
公開 IP に向ける。**ドメインを持っていないなら `<VPS_IP>.sslip.io`**
（例 `203.0.113.10.sslip.io`）を使えば DNS 設定は不要 — そのまま IP に解決され、
Caddy がその名前で証明書を取る。

#### C-1. ホスト名を用意して確認

```bash
# 別マシンから。VPS の公開 IP が返ればOK（sslip.io なら設定不要で必ず返る）
dig +short api.example.com
```

#### C-2. ファイアウォールを 22 / 80 / 443 だけに

VPS 側:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp        # ACME HTTP-01 チャレンジに必須
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

クラウド事業者側の Security Group / ネットワーク ACL でも 22/80/443 を許可
（80/443 が事業者ファイアウォールで閉じていると証明書取得に失敗する）。

#### C-3. 本番 env を置く（リポジトリ root）

```bash
cd <repo>            # compose.yaml のある場所
cp deploy/.env.prod.example .env
$EDITOR .env         # API_DOMAIN を実際の値に。OLLAMA_MODEL=gemma3:1b。DB パスワードも
```

#### C-4. 起動

```bash
docker compose -f compose.yaml -f deploy/compose.prod.yaml up -d --build
docker compose -f compose.yaml -f deploy/compose.prod.yaml logs -f caddy
```

`certificate obtained successfully` が出れば TLS 準備完了（初回は数十秒）。
`deploy/compose.prod.yaml` は Postgres `5432` / Ollama `11434` / backend の
生 `3000` の publish を止め、`NODE_ENV=production` を強制する。
`ports: !reset []` は Docker Compose v2.24.0+ 必須（古い場合は
[`deploy/README.md`](../../deploy/README.md) の手動手順）。

#### C-5. 確認

```bash
# VPS の外から。-k なしで通ること（＝証明書が有効）
curl https://api.example.com/api/v1/health
# → {"status":"ok","service":"team-nap-api",...}
```

通れば **これが `<public-api-host>`**。Vercel の
`EXPO_PUBLIC_API_URL = https://api.example.com/api/v1`。

#### C-6. 本番公開チェックリスト（「直接公開して安全か」）

ハッカソン審査のような **短期・少人数のデモ** なら、下の「最低限」だけで概ね可。
**本番（ストア公開後の常時運用）では「本番で追加」もすべて必須。**

最低限（デモでも必須）:

- [ ] ファイアウォールが 22/80/443 のみ（C-2）。
- [ ] Postgres / Ollama を publish しない（C-4 の overlay が実施）。
- [ ] `NODE_ENV=production`（`/auth/debug` 等を無効化）。
- [ ] DB パスワードを compose 既定 `teamnap_dev` から変更。

本番で追加（**現状は未対応** — コード変更が要るものは別 PR）:

- [ ] **シードデータが入っていない**こと。本番 DB で `npm run db:seed` /
      `db:seed:judges` を実行しない（パスワードが公開済み →
      [test-account.md](../testing/test-account.md)）。
- [ ] **レート制限**: `/auth/login` などに総当たり対策が無い。
      `express-rate-limit` を `/auth/*` に入れる、または Caddy 側で `rate_limit`。
- [ ] **CORS を絞る**: 現状 `app.use(cors())` で全オリジン許可。本番の Web
      オリジン（独自ドメイン）だけに絞る（`WEB_ORIGIN` 環境変数化）。
- [ ] **バックアップ**: `postgres_data` の定期バックアップと復元手順の確認
      （[setup.md「永続化・バックアップ・運用」](../development/setup.md)）。
- [ ] **監視**: `GET /api/v1/health` を外部の死活監視に登録し、落ちたら通知が来るようにする。
- [ ] **デモ用の挙動を無効化**: Google 未連携時にサンプル予定を取り込む
      フォールバック（`google-calendar-sample.ts`）を本番では使わない。
- [ ] `/auth/signup` は誰でも叩ける（公開アプリとしては正常）。大量登録対策は
      レート制限で兼ねる。

デモ用に一時公開しただけの環境は、終わったら落とす:
`docker compose ... down` ＋ `ufw deny 80,443`。

IP を隠したい / DDoS 対策が欲しいが**トンネルは使いたくない**場合は、
ドメインを Cloudflare の DNS に載せて対象レコードを **プロキシ（オレンジ雲）**
にするだけでよい（Caddy は VPS 上のまま、`cloudflared` は不要）。その場合
Caddy の証明書は DNS-01 か、Cloudflare の「Full (strict)」+ Origin 証明書に。

> **補足**: フロントも VPS の Caddy で配信すれば Vercel すら不要（1 オリジン・
> CORS 不要）。ただし Vercel の CDN / push デプロイ / プレビュー URL は失う。

---

## 3. フロントを Vercel に出す（不採用・参考）

> **この節は本番では使わない。** Vercel は最終的なデプロイ構成に含めない（冒頭の決定を参照）。

Expo Web は **静的 SPA**（`app.json` に `web.output` 指定なし = `single`）。
Vercel は静的配信するだけ。

### 3.1 プロジェクト設定（Vercel ダッシュボード）

| 項目 | 値 | 備考 |
| --- | --- | --- |
| Root Directory | `mobile` | **ここだけダッシュボードでしか設定できない。** モノレポ（npm workspaces ではない）なので必須。「Edit」で `mobile` フォルダを選ぶ |
| Framework Preset | Other | |
| Build Command | （空でよい） | `mobile/vercel.json` の `buildCommand` が使われる（`npx expo export -p web`） |
| Output Directory | （空でよい） | 同上 → `dist` |
| Install Command | （空でよい） | 同上 → `npm install` |
| Node.js Version | 20 以上 | Settings → General。既定で可 |

### 3.2 `mobile/vercel.json`（リポジトリにコミット済み）

ビルド設定と SPA フォールバック（直リンク `/home` などで 404 にしない）を
ファイルで固定している。Vercel は Root Directory 直下の `vercel.json` を読む:

```json
{
  "framework": null,
  "installCommand": "npm install",
  "buildCommand": "npx expo export -p web",
  "outputDirectory": "dist",
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

> 全許可のリライトだが、Vercel は**実在する静的ファイル**（`/_expo/static/...`
> など）を先に返し、ファイルが無いパスだけ `index.html` に書き換えるので安全。

### 3.3 ビルド環境変数（Production + Preview 両方）

`.env` は Vercel では読まれない。ダッシュボードの Environment Variables で:

```
EXPO_PUBLIC_API_URL = https://api.example.com/api/v1
# Google ログインを使うなら（任意）
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = xxxx.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = xxxx.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = xxxx.apps.googleusercontent.com
```

`ws://` は `mobile/src/services/realtime.ts` が `wss://` に自動置換するので、
`EXPO_PUBLIC_API_URL` が `https://` である限り WebSocket も TLS で繋がる。

### 3.4 ドメイン

- デモ・テスト段階なら無料の `*.vercel.app` のままでよい。本番は独自ドメインを推奨。
- 独自ドメインを付ける場合: Vercel の Domains で追加 → 表示された CNAME /
  A レコードを DNS に登録。Cloudflare でドメインを管理しているなら
  そこに CNAME を足すだけ（案 A と同じゾーンで完結できる）。

> **Vercel Hobby プランは個人・非商用向け。** ハッカソンのデモはその範囲だったが、
> 本番としてチーム・事業で公開するなら **Vercel Pro** にするか、Cloudflare Pages
> （無料・静的）など利用規約上問題のないホスティングに置き換える（同手順で可能）。
> 最新の条件は各サービスの利用規約で確認すること。

---

## 4. ネイティブ（EAS ビルド）も同じ API を指す

Web だけでなく iOS / Android の preview ビルドも公開 API を使えるようにする:

```bash
cd mobile
eas env:set --environment preview --name EXPO_PUBLIC_API_URL \
  --value https://api.example.com/api/v1
# 以降のビルドから反映
eas build --profile preview --platform all
```

配布方法（リンク配布 / Appetize / TestFlight）は
[device-testing.md](../testing/device-testing.md) の §7 系を参照。

---

## 5. 公開 API のためのバックエンド調整

分離とは無関係でも、**外に晒す**なら入れておきたい設定。コードに手を入れる
ものは別 PR（このドキュメントは方針のみ）。

| 項目 | いま | 公開時の推奨 |
| --- | --- | --- |
| `NODE_ENV` | — | **`production`**（`/auth/debug`・リセットトークンのレスポンス露出が無効に。[setup.md](../development/setup.md#1-取得と環境設定)） |
| `OLLAMA_MODEL` | `gemma4:e2b` | **`gemma3:1b`**（8GB 制約。§6）または Ollama 停止 |
| Postgres `:5432` / Ollama `:11434` の publish | `compose.yaml` が公開 | **publish を外す**（`ports:` 削除）。案 A/B なら backend の `:3000` も外せる |
| CORS | `app.use(cors())`（全許可） | 既知オリジン（Vercel ドメイン + `localhost`）に絞る。`WEB_ORIGIN` 環境変数化 — 別 PR |
| レート制限 | 無し | 少なくとも `/auth/*` に `express-rate-limit` — 別 PR |
| `HOST` | `0.0.0.0` | 案 A/B（同ホストのトンネル）なら `127.0.0.1` でも可。Docker 網なら `0.0.0.0` のまま |
| ヘルスチェック | `GET /api/v1/health` | トンネル / uptime 監視のターゲットに |

Google 連携を使うなら:

- バックエンド `GOOGLE_OAUTH_REDIRECT_URIS` に **Vercel の URL** を追加。
- Google Cloud Console の Web OAuth クライアントの「承認済み JavaScript 生成元 /
  リダイレクト URI」に同じ Vercel URL を追加。
- 詳細は [google-integration.md §5](../design/google-integration.md#5-google-cloud-console-設定)。

---

## 6. 8GB VPS のメモリ試算

| コンポーネント | アイドル | 負荷時（少人数） |
| --- | --- | --- |
| OS + Docker + Tailscale | 〜0.4–0.7 GB | 同 |
| Postgres 17（小規模） | 〜0.2 GB | 〜0.3–0.5 GB |
| Backend（Node） | 〜0.12 GB | 〜0.2–0.35 GB |
| cloudflared / Caddy | 〜0.05 GB | 〜0.1 GB |
| Ollama + `gemma3:1b`（ロード時） | 〜0（未ロード） | 〜1.2–1.8 GB |
| **合計** | **〜1.5 GB** | **〜2.5–3.5 GB** |

→ 8GB なら余裕。**`gemma4:e2b` は使わない**（モデルだけで 7GB 超 → OOM kill、
AI がフォールバックに落ちるだけでなく他プロセスも巻き添え）。
CPU-only では `gemma4:e2b` は文字化けする既知問題もある（PR #58）。

CPU スパイクが気になるなら **Ollama を止めて**定型文フォールバック運用が
一番安全（AI アドバイスは「ルールベース + 用意した文面」に自動で切り替わる）。
その場合 `OLLAMA_URL` を届かない値にするか ollama サービスを起動しない。

---

## 7. デプロイ・リリース ランブック

### リリース前に

1. `git pull && docker compose up -d --build`（VPS）。マイグレーションは
   起動前に `migrate` サービスの `prisma migrate deploy` で自動。
2. トンネル / Funnel が **常駐サービス**として自動再起動する状態か確認
   （`systemctl status cloudflared` など）。
3. Vercel の Production デプロイが緑。`EXPO_PUBLIC_API_URL` が正しい値で
   焼かれているか、公開ページの Network タブで API 先を確認。
4. **携帯回線（Wi-Fi / tailnet ではない）** から一連の動作確認。

### スモークチェック（公開 URL で）

- [ ] `https://<vercel>` が HTTPS で開く
- [ ] `curl https://api.example.com/api/v1/health` が `{"status":"ok"}`
- [ ] サインアップ → オンボーディング → ホーム表示
- [ ] 別ブラウザでもログインし、在席ドット / ナッジがリアルタイム反映
      （DevTools Network に `wss://.../api/v1/realtime` が Open）
- [ ] 仮眠タイマー → 「仮眠中」が相手側に即反映
- [ ] AI アドバイスが出る（Ollama 稼働時）or 定型文が出る（停止時）
- [ ] （Google 連携を設定していれば）Google ログイン → カレンダー「今すぐ同期」で実際の予定が入る
- [ ] 本番 DB にシードアカウント（`judge2026` など）でログイン**できない**こと

### つまずきポイント

| 症状 | 見るところ |
| --- | --- |
| 画面は出るが API が全滅（"Failed to fetch"） | 公開ページのビルドに `EXPO_PUBLIC_API_URL` が焼かれているか（ページソース検索）。`curl .../health`。トンネル稼働。 |
| API は動くがリアルタイムだけ死ぬ | Network に `ws://`（＝mixed content でブロック）が出ていないか → `EXPO_PUBLIC_API_URL` を `https://` に。トンネルの ingress が `/api/v1/realtime` を通すか。 |
| CORS エラー | `cors()` が有効か。CORS を絞った場合は許可リストに Vercel ドメインがあるか。 |
| Google ログインだけ失敗 | リダイレクト URI（Vercel の URL）が backend の許可リスト と Google Console の両方に登録済みか。 |
| 途中から重い / 落ちる | `docker stats`。`gemma4:e2b` を使っていないか。使っていれば `gemma3:1b` へ。 |

### フロントが API に繋がらないとき（詳細な切り分け）

原因はほぼ次の 3 層のどれか。**上から順に**確認する。

```text
① ビルドに API URL が入っているか   →  ② API が公開で生きているか   →  ③ ブラウザがブロックしていないか
   (Vercel の環境変数 + 再デプロイ)       (トンネル / backend コンテナ)      (mixed content / CORS / 証明書)
```

#### ① ビルドに `EXPO_PUBLIC_API_URL` が焼き込まれているか（いちばん多い）

`EXPO_PUBLIC_*` は**ビルド時に静的に埋め込まれる**。実行時の設定変更やランタイム
`.env` は効かない。

1. 公開ページを開く → DevTools → **Network** タブ → 何か操作（ログイン等）。
2. リクエストの宛先を見る:
   - `http://localhost:3000/...` や `http://10.x...` に飛んでいる
     → **環境変数が未設定のままビルドされた**（ローカル用の値が残っている）。
   - `undefined/auth/login` や、リクエストが即エラー（`ApiError` / 「接続先が
     設定されていません」）→ 環境変数が**空**。
   - `https://instance-...ts.net/api/v1/...` に飛んでいる → ① は OK。② へ。

**直し方**

1. Vercel → プロジェクト → **Settings → Environment Variables**。
   - `EXPO_PUBLIC_API_URL` = `https://<公開APIホスト>/api/v1`
     （末尾の `/api/v1` 必須・末尾スラッシュ**なし**）
   - スコープは **Production と Preview の両方**にチェック（Preview URL で
     試しているのに Production にしか入れていない、が定番ミス）。
2. **必ず再デプロイ**。環境変数を足しただけでは反映されない。
   Deployments → 最新 → **Redeploy**（ビルドキャッシュは使わない方が確実）。
   または `git commit --allow-empty -m "redeploy" && git push`。
3. 再度ページを開き、Network の宛先が新しい URL になっているか確認。
   ビルド成果物に URL が入ったかは、公開ページの JS を開いて
   `ts.net` などで検索しても確認できる。

> `mobile/.env` は Vercel では**読まれない**。値は必ずダッシュボードで設定する。

#### ② API 単体が「公開で」到達できるか

**Tailscale / VPN を切った端末**（スマホのモバイル回線など）で:

```bash
curl -i https://<公開APIホスト>/api/v1/health
```

| 結果 | 意味 / 対応 |
| --- | --- |
| `200` + `{"status":"ok",...}` | ② は OK。③ へ。 |
| つながらない / タイムアウト / `curl: (7)` | 公開経路が死んでいる。Tailscale Funnel なら VPS で `tailscale funnel status`（`/` が `http://127.0.0.1:3000` を指しているか）。指してなければ `sudo tailscale funnel --bg 3000`。Cloudflare Tunnel なら `journalctl -u cloudflared -f`。 |
| `502` / `503` | 経路は生きているが backend が落ちている。VPS で `docker compose ps` / `docker compose logs --tail=50 backend`。ローカル疎通 `curl http://127.0.0.1:3000/api/v1/health`。 |
| `404`（HTML が返る） | パスが違う。`/api/v1/health` になっているか（`/health` 単体ではない）。トンネルがルート `/` を丸ごと `:3000` に渡しているか。 |
| 証明書エラー（`curl` で `-k` が要る） | TLS 未整備。Funnel は自動発行なので出ないはず。案 C の Caddy なら `certificate obtained` が出るまで待つ／80 番が事業者ファイアウォールで塞がれていないか。 |

`curl` が通ったのにブラウザから繋がらないなら、原因は必ず ③。

#### ③ ブラウザ側のブロック

DevTools の **Console** と **Network** を必ず見る。エラー文で切り分く:

| Console / Network の見え方 | 原因 | 直し方 |
| --- | --- | --- |
| `blocked by CORS policy: ... access the `local` address space` / `Permission was denied` / `net::ERR_FAILED` | **Chrome の Private Network Access**。公開ページ（Vercel）から「プライベート／ローカル扱いの IP」への fetch がブロックされている。API ホスト名が **`100.64.0.0/10`（Tailscale の CGNAT IP）に解決**しているのが原因（＝自分の端末が Tailscale に繋がっていて MagicDNS が `.ts.net` を `100.x` に返している）。`Access-Control-Allow-Origin: *` は出ているので**通常の CORS ではない**。 | 下の「PNA / Tailscale IP でブロックされる」節。要は **公開 IP に解決するホスト名**で API を出す。 |
| `Mixed Content: ... was loaded over HTTPS but requested an insecure ... http://` | `EXPO_PUBLIC_API_URL` が `http://` になっている（または API ホストが HTTP のみ） | 値を `https://` に。API を HTTPS で公開（§2）。 |
| `blocked by CORS policy` / `No 'Access-Control-Allow-Origin'` | backend が CORS ヘッダを返していない。※ 素の構成は `app.use(cors())` で全許可なので、これが出る＝**backend がエラーページを返している**（＝実は ② の 502/404）か、CORS を独自に絞った | まず ② を再確認。CORS を絞ったなら許可リストに Vercel ドメインを追加。 |
| `net::ERR_CERT_...` | API の証明書が無効 | ② の証明書行を参照。 |
| リクエストは `200` だが画面が動かない | API ではなく**フロントのルーティング**（SPA リライト未設定 → 直リンクで白画面）。`mobile/vercel.json` の `rewrites` が効いているか | §3.2。`vercel.json` が `mobile/` 直下にあるか、Root Directory が `mobile` か。 |
| `401` ばかり返る | トークン未保存 / 期限切れ。ログインからやり直す。web は localStorage にトークンを持つのでシークレットウィンドウで検証。 | — |

#### PNA / Tailscale IP でブロックされる（`.ts.net` を API に直接使ったとき）

症状: Console に
`has been blocked by CORS policy: Permission was denied for this request to
access the `local` address space` ＋ `net::ERR_FAILED`。`curl` では 200 が
返る。

原因: **`instance-xxxx.tailXXXX.ts.net` を `EXPO_PUBLIC_API_URL` にそのまま
使っている**。自分の端末が Tailscale に繋がっていると MagicDNS がこの名前を
Tailscale の `100.64.0.0/10`（CGNAT）アドレスに解決する。Chrome は公開オリジン
（`https://*.vercel.app`）から `100.x` などプライベート空間への fetch を
Private Network Access で禁止する。

- **一般ユーザー（Tailscale 非接続）**は、Funnel 有効なら同じ名前が Funnel の
  **公開 IP** に解決するので PNA では止まらない。＝**自分の Tailscale 端末
  からだけ再現し、ユーザー側では動く**可能性がある。ただし検証しづらく脆い。
- 確認: 端末で `dig +short instance-xxxx.tailXXXX.ts.net` → `100.x` が返れば
  この現象。端末の Tailscale を切る（`tailscale down`）か、スマホのモバイル
  回線で Vercel サイトを開いて動けば、ユーザー側は問題なし。
- **恒久対策（推奨）**: API を **公開 IP に解決するホスト名**で出す。
  `.ts.net` の MagicDNS 名は使わない。
  - VPS の公開 IP を持つドメイン / サブドメイン（A レコード）＋ nginx or Caddy ＋
    Let's Encrypt。
  - ドメインが無ければ `<VPS の公開IP>.sslip.io`（DNS 設定不要）。
  - Cloudflare Tunnel（§2 案 A）なら `api.example.com` が常に公開 IP。
  いずれかにして `EXPO_PUBLIC_API_URL=https://<その名前>/api/v1` → 再デプロイ。

#### REST は通るが WebSocket（在席リアルタイム）だけ落ちる

症状: ログインやデータ取得は動くが、在席ドット・ナッジが即時反映されない。

1. DevTools → Network → **WS** フィルタ。
   `wss://<APIホスト>/api/v1/realtime?token=...` が **101 Switching Protocols**
   になっているか。
2. `ws://`（`s` 無し）で出ている → mixed content。`EXPO_PUBLIC_API_URL` が
   `https://` か確認（`realtime.ts` は先頭 `http`→`ws` 置換なので、`https` なら
   自動で `wss`）。
3. `101` にならず落ちる → 公開経路が Upgrade を通していない。
   Tailscale Funnel / Cloudflare Tunnel / Caddy はいずれも既定で WS 対応。
   Cloudflare 使用時はダッシュボードの Network → **WebSockets** が ON か。
4. 接続はするがすぐ切れる → backend の `authenticate` がトークンを弾いている。
   まず REST で `GET /api/v1/auth/me` が通るトークンか確認。

#### 「設定したのに直らない」チェック

- Vercel の環境変数を足した後、**Redeploy したか**（自動では反映されない）。
- 見ている URL は **Production か Preview か**。環境変数のスコープと一致しているか。
- ブラウザキャッシュ / Service Worker。ハードリロード（Cmd+Shift+R）か
  シークレットウィンドウで確認。
- 値のタイプミス: `https://` / `/api/v1` あり / 末尾スラッシュなし。
- API URL を変えたら **EAS 側**（`eas env:set --environment preview ...`）も
  更新して再ビルドしないと、ネイティブアプリは古い URL のまま。

#### 最短の自己診断（コピペ）

```bash
# 1) API は公開で生きているか（Tailscale を切った端末で）
curl -i https://<APIホスト>/api/v1/health

# 2) CORS プリフライトが通るか（Vercel のドメインを Origin に）
curl -i -X OPTIONS https://<APIホスト>/api/v1/auth/login \
  -H "Origin: https://<vercelドメイン>" \
  -H "Access-Control-Request-Method: POST"
#   → 204/200 + Access-Control-Allow-Origin ヘッダが返れば OK

# 3) 実リクエスト
curl -i -X POST https://<APIホスト>/api/v1/auth/login \
  -H "Origin: https://<vercelドメイン>" -H "content-type: application/json" \
  -d '{"email":"x@example.com","password":"wrong"}'
#   → 401 + 日本語エラー JSON が返れば、API 経路は完全に生きている
#     （あとは①のビルド埋め込みの問題）
```

### ログ / 復旧

```bash
docker compose logs -f backend
journalctl -u cloudflared -f
docker compose restart backend
systemctl restart cloudflared
```

フロントのロールバックは Vercel ダッシュボード → Deployments → 前のデプロイを
Promote。

---

## 8. コスト

| 項目 | 料金 |
| --- | --- |
| VPS（既存） | 変わらず |
| Cloudflare Tunnel + DNS | $0（無料プラン） |
| Tailscale Funnel | $0（Personal プランでも可） |
| Vercel Hobby / Cloudflare Pages | $0 |
| ドメイン | 取得する場合のみ年 $10 前後（無料サブドメインで済むなら $0） |

---

## 9. まとめ（最短ルート）

1. VPS: `OLLAMA_MODEL=gemma3:1b`、`NODE_ENV=production`、`compose.yaml` の
   `db` / `ollama` の `ports:` を削除。
2. VPS: **案 A**（Cloudflare Tunnel）で `https://api.example.com` を用意。
3. Vercel: Root Directory=`mobile` を設定（ビルド設定と SPA リライトは
   コミット済みの `mobile/vercel.json` が担う）、環境変数
   `EXPO_PUBLIC_API_URL=https://api.example.com/api/v1` を Production + Preview に追加。
4. `eas env:set --environment preview ...` でネイティブも同 API に。
5. §2 C-6 の本番チェックリストを満たす。
6. §7 のスモークチェックを携帯回線で通す。
