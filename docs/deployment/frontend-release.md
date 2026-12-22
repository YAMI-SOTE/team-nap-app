# フロントエンド（iOS アプリ）リリース手順

Team Nap のアプリを **EAS Build → EAS Submit → TestFlight → App Store 審査 → 公開** まで
の手順。Backend（VPS）の公開は [split-deployment.md](./split-deployment.md) と
[`deploy/README.md`](../../deploy/README.md)、各ツールの関係は
[build-ecosystem.md](../development/build-ecosystem.md) を参照。

- v1 の配布先は **iOS（App Store）のみ**。Web 版（Vercel 等）と Android（Google Play）は対象外。
- すべての `eas` コマンドは **Windows / macOS どちらからでも実行できる**（ビルドは Expo のクラウドの macOS で行われる）。Mac と Xcode は不要。
- 日程は [implementation-checklist.md](../development/implementation-checklist.md) の「リリース計画」。

---

## 1. 全体像

```
                  ┌───────────── Expo（EAS） ─────────────┐        ┌──────── Apple ────────┐
mobile/ ─────────►│ EAS Build（production）                │        │ App Store Connect      │
 app.json         │  ・EAS 環境変数 production を読む       │ .ipa   │  ・TestFlight          │
 eas.json         │  ・JS をバンドルして同梱                │───────►│  ・審査                │──► App Store
                  │  ・Apple 証明書で署名                   │ EAS    │  ・公開                │
                  │ EAS Submit（アップロード）              │ Submit └───────────────────────┘
                  └────────────────────────────────────────┘
                                         │ 実行時の API 通信（Expo は経由しない）
                         アプリ ─────────┴──────► https://<API_DOMAIN>/api/v1（VPS）
```

| 役割 | 担当 |
| --- | --- |
| ソースコード | GitHub |
| ビルド・署名・アップロード、証明書と環境変数の保管 | Expo（EAS）。プロジェクト `@nhashjps-team/team-nap` |
| TestFlight 配信・ストア情報・審査・公開 | Apple（App Store Connect） |
| API・DB・WebSocket | VPS（Docker Compose ＋ Caddy） |

---

## 2. 一度だけ行う準備

### 2‑1. Apple

| 項目 | 内容 |
| --- | --- |
| Apple Developer Program | 年額 $99。リリース作業者は Apple チームで **Admin または App Manager** 以上 |
| App ID / Bundle ID | `app.teamnap.mobile`（`app.json` の `ios.bundleIdentifier`）。初回 EAS ビルド時に EAS が自動登録できる |
| App Store Connect のアプリ | 「マイ App」→「新規 App」。プラットフォーム iOS、名前、主言語（日本語）、Bundle ID `app.teamnap.mobile`、SKU（任意の一意な文字列） |
| App Store Connect API キー（推奨） | 「ユーザとアクセス」→「統合」→ App Store Connect API。`eas submit` を Apple ID の 2 ファクタ認証なしで実行できる |

### 2‑2. Expo（EAS）

```bash
npm i -g eas-cli
eas login
eas whoami                 # ログイン中のアカウントを確認
cd mobile
eas project:info           # @nhashjps-team/team-nap と ID が出ること
```

- `app.json` の `owner: "nhashjps-team"` / `slug: "team-nap"` /
  `extra.eas.projectId: "8618735f-…"` が EAS プロジェクトとの紐付け。**変更しない**。
- リリース作業者は Expo org `nhashjps-team` の **Developer 以上**。

### 2‑3. 署名情報（Credentials）

- 初回の `eas build -p ios --profile production` で EAS が Apple にログインし、
  **Distribution Certificate** と **Provisioning Profile** を作成・保管する（「Let EAS handle it」を選ぶ）。
- 確認・管理：`eas credentials -p ios`
- **プッシュ通知用の APNs キー**も同じ `eas credentials` から作成・登録する
  （`expo-notifications` を使っているため必須）。TestFlight で通知が届くことを確認する。

### 2‑4. 本番用 EAS 環境変数

```bash
eas env:set --environment production --name EXPO_PUBLIC_API_URL \
  --value https://<API_DOMAIN>/api/v1 --visibility plaintext
eas env:list --environment production
```

- `production` プロファイルのビルドはこの値を**ビルド時に焼き込む**。`mobile/.env` は使われない。
- Google ログインを出す場合のみ `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` なども `production` に登録する。
- `preview` 環境（テスト配布用）とは別。値を混同しない。

---

## 3. リリースの順序

**Backend を先に、アプリを後に。** アプリは一度配布すると古い版が使われ続けるため、
API は「新旧どちらのアプリからも動く」状態を保つ。

1. Backend を VPS にデプロイ（`git pull` → `docker compose -f compose.yaml -f deploy/compose.prod.yaml up -d --build`）
2. 疎通確認：`curl https://<API_DOMAIN>/api/v1/health` → `{"status":"ok",...}`
3. アプリをビルド → 提出（§4）
4. TestFlight で確認（§5）
5. 審査に提出 → 公開（§6）

---

## 4. ビルドと提出

### 4‑1. バージョン番号

| 番号 | 場所 | 管理 |
| --- | --- | --- |
| バージョン（ユーザーに見える。例 `1.0.0`） | `app.json` の `expo.version` | **手動**。ストアに出す版ごとに上げる |
| ビルド番号（`CFBundleVersion`） | EAS 側 | **自動**（`eas.json`：`appVersionSource: "remote"`, `autoIncrement: true`） |

同じバージョンのまま何度でもビルドして TestFlight に上げられる（ビルド番号だけ増える）。

### 4‑2. ビルド

```bash
cd mobile
eas build -p ios --profile production
```

- `main` の最新コミットから実行する（手元の未コミット変更もアップロードされるので注意）。
- 進捗とログは expo.dev のビルドページ。完了すると `.ipa` が EAS に保存される。

### 4‑3. App Store Connect へアップロード

```bash
eas submit -p ios --latest          # 直近の production ビルドを提出
# または、ビルドと提出を 1 回で
eas build -p ios --profile production --auto-submit
```

- 初回は App Store Connect のアプリ（`ascAppId`）と API キーを聞かれる。
  毎回聞かれないようにするには `eas.json` の `submit.production.ios.ascAppId` に App ID を書く。
- 暗号化の輸出コンプライアンスは `app.json` の `ITSAppUsesNonExemptEncryption: false` で回答済み。

---

## 5. TestFlight

アップロード後、App Store Connect で「処理中」→ 数分〜数十分で TestFlight に出る。

| 種類 | 対象 | Apple の審査 | 上限 |
| --- | --- | --- | --- |
| **内部テスター** | App Store Connect に登録したチームメンバー | 不要（すぐ配信） | 100 人 |
| **外部テスター** | メールまたは公開リンクで招待した人 | 初回ビルドのみベータ版審査あり | 10,000 人 |

テスターの手順：iPhone / iPad に **TestFlight アプリ**をインストール → 招待メール or 公開リンクを開く →
Team Nap をインストール。Mac・Expo アカウント・リポジトリはいずれも不要。

TestFlight で必ず確認すること：

- [ ] ログイン・新規登録・パスワード再設定（本番 API に繋がっているか）
- [ ] プッシュ通知（ナッジ・チーム仮眠提案）が実機に届く
- [ ] チームのライブ在席（WebSocket）が 2 台で反映される
- [ ] `(dev)/ai-test` 画面に到達できない
- [ ] 小さい画面（iPhone SE）〜大きい画面、iPad（`supportsTablet: true` のため）
- [ ] 携帯回線（Wi‑Fi ではない）でも動く

ビルドの有効期限は 90 日。問題のあるビルドは TestFlight で「期限切れにする」。

---

## 6. 審査への提出と公開

### 6‑1. App Store Connect に入力するもの

| 項目 | 注意 |
| --- | --- |
| スクリーンショット | iPhone 6.9" 用が必須。**`supportsTablet: true` のため iPad 13" 用も必須** |
| 説明文・キーワード・サポート URL | — |
| プライバシーポリシー URL | 必須 |
| App のプライバシー（データ収集の申告） | メールアドレス・利用データなど、Backend が保存する項目と一致させる |
| 年齢制限 | アンケートに回答 |
| 審査用ログイン情報 | [test-account.md](../testing/test-account.md)「ストア審査用アカウント」。チーム機能用に追加アカウントも記載 |
| 審査メモ | チーム機能の見方、通知の試し方など |

審査で見られやすい点：

- アプリ内から**アカウント削除**ができること（実装済み：`deleteAccount`）
- Google ログインを出す場合は **Sign in with Apple** も必要
- 開発用画面・ダミーデータが本番に出ていないこと

### 6‑2. 提出と公開

1. App Store Connect →「配信用のビルド」で TestFlight 済みのビルドを選ぶ
2. 「審査へ提出」。通常 1〜2 日（年末年始は Apple の休止期間あり）
3. 承認後の公開方法を選ぶ：**手動リリース**（推奨。Backend の状態を確認してから公開）または自動
4. 必要なら「段階的リリース」（7 日かけて自動アップデートを配信）

---

## 7. 更新・問題発生時

- **ストアのアプリはロールバックできない。** 修正版をビルド → 提出 → 審査、の流れになる。
  急ぎの場合は App Store Connect で「審査の迅速化」を申請できる。
- API 側の不具合は VPS 側でロールバックする（[split-deployment.md](./split-deployment.md) §7）。
  アプリと Backend は独立しているので、多くの不具合は Backend 側だけで直せる。
- API の接続先（`EXPO_PUBLIC_API_URL`）を変える場合は、**新しいドメインを先に稼働** →
  アプリを再ビルド → 審査 → 公開 → 古いアプリが十分減るまで旧ドメインも残す。
- OTA アップデート（EAS Update）は導入していない。JS の修正もすべて新しいビルドが必要。

---

## 8. リリース前チェックリスト

- [ ] `eas whoami` / `eas project:info` が `@nhashjps-team/team-nap` を指している
- [ ] `eas env:list --environment production` の `EXPO_PUBLIC_API_URL` が本番 VPS
- [ ] `curl https://<API_DOMAIN>/api/v1/health` が `ok`
- [ ] 本番 DB にシードを入れていない
- [ ] `app.json` の `version` を更新した
- [ ] `eas credentials -p ios` で証明書・APNs キーが有効
- [ ] TestFlight で §5 の項目をすべて確認
- [ ] App Store Connect の §6‑1 をすべて入力
- [ ] 監視・エラー追跡が動いている（[monitoring.md](./monitoring.md)）
