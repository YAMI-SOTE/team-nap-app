# 監視・計測（Observability）

| 何を見るか | 仕組み | 節 |
|---|---|---|
| リクエストごとの応答時間 | `request-logger.middleware.ts` の JSON ログ | §1 |
| ルート別 p50 / p95 | `scripts/latency-report.mjs`（または jq） | §2 |
| 遅い DB クエリ | Prisma の `slow_query` 警告ログ | §3 |
| 死活・応答時間 | `GET /api/v1/health` + UptimeRobot | §4 |
| サーバーの CPU / メモリ / ディスク | Netdata（`deploy/compose.monitoring.yaml`） | §5 |
| エラー・トレース | Sentry（`backend/src/instrument.ts`） | §6 |

モバイルアプリ側（クラッシュ・起動時間・画面の描画）は [testing/performance-testing.md](../testing/performance-testing.md)。

---

## 1. リクエストログ（JSON）

`backend/src/middleware/request-logger.middleware.ts` がリクエストごとに 1 行ログを出す。
形式は環境変数 `LOG_FORMAT` で切り替える（未設定なら本番 `json`、それ以外 `text`）。

```text
# LOG_FORMAT=text（開発）
GET /api/v1/home/summary 200 4.2ms

# LOG_FORMAT=json（本番）
{"time":"2026-12-04T09:00:00.000Z","level":"info","event":"request","method":"GET","route":"/api/v1/home/summary","path":"/api/v1/home/summary","status":200,"ms":4.2}
```

- `route` は UUID・数値・長いトークンを `:id` にまとめたもの（ルート別集計用）
- クエリ文字列はログに残さない（トークン漏えい防止）
- 5xx は `level: "error"` になる

本番ログの確認:

```bash
docker compose -f compose.yaml -f deploy/compose.prod.yaml logs backend --no-log-prefix --since 1h \
  | grep '^{' | jq 'select(.event == "request" and .ms > 500)'
```

---

## 2. ルート別 p50 / p95

`backend/scripts/latency-report.mjs` が JSON ログを読み、ルート別に p50 / p95 / p99 / max / 5xx 件数を出す。
依存パッケージなし（Node だけで動く）。JSON 以外の行は無視する。

```bash
# VPS 上で直近 24 時間分（backend コンテナ内の node を使う）
docker compose -f compose.yaml -f deploy/compose.prod.yaml logs backend --no-log-prefix --since 24h \
  | docker compose -f compose.yaml -f deploy/compose.prod.yaml exec -T backend node scripts/latency-report.mjs --min-count 5

# 手元で、保存したログファイルから
cd backend && npm run -s logs:latency -- app.log
```

```text
route                        count    p50     p95     p99      max  5xx
---------------------------  -----  -----  ------  ------  -------  ---
POST /api/v1/ai/comment         42  21000ms  38000ms  52000ms  60000ms    3
GET /api/v1/home/summary      1830    6ms    41ms    95ms    310ms    0
```

オプション: `--min-count N`（件数が少ないルートを隠す）、`--sort p95|p50|count|route`、`--json`。

jq だけで済ませたい場合:

```bash
… logs backend --no-log-prefix --since 24h | grep '^{' \
  | jq -s '[.[] | select(.event == "request")] | group_by(.method + " " + .route)
      | map((map(.ms) | sort) as $s | {route: (.[0].method + " " + .[0].route), count: ($s|length),
            p50: $s[(($s|length) * 0.50 | ceil) - 1], p95: $s[(($s|length) * 0.95 | ceil) - 1]})
      | sort_by(-.p95)'
```

監視サービス（Datadog / Grafana Loki / Better Stack など）に送る場合も、JSON 1 行をそのまま取り込めば
`route` でグループ化して `ms` のパーセンタイルを出せる。

---

## 3. Prisma の遅いクエリ

`backend/src/lib/prisma.ts` で設定。

| 環境変数 | デフォルト | 内容 |
|---|---|---|
| `PRISMA_LOG_QUERIES` | 開発 `true` / それ以外 `false` | Prisma 標準の `log: ["query"]`。全 SQL を出す |
| `SLOW_QUERY_MS` | `200` | これを超えた操作を `slow_query` 警告として記録（test 以外の全環境） |

```text
# text
[slow query] NapRecord.findMany 342ms (> 200ms)
# json
{"time":"…","level":"warn","event":"slow_query","query":"NapRecord.findMany","ms":342,"thresholdMs":200}
```

開発中に SQL がうるさい場合は `backend/.env` に `PRISMA_LOG_QUERIES=false`。

本番で遅いクエリを集計:

```bash
… logs backend --no-log-prefix --since 24h | grep '^{' \
  | jq -s '[.[] | select(.event == "slow_query")] | group_by(.query)
      | map({query: .[0].query, count: length, maxMs: (map(.ms) | max)}) | sort_by(-.count)'
```

---

## 4. 死活監視（`/api/v1/health`）

`GET /api/v1/health` は Postgres に `SELECT 1`（タイムアウト 2 秒）を投げ、API が実際に応答できるかを返す。

```jsonc
// 200 OK
{"status":"ok","service":"team-nap-api","timestamp":"…","uptimeSec":86400,"checks":{"db":{"status":"ok","ms":2}}}
// 503 Service Unavailable（DB に届かない）
{"status":"error", … ,"checks":{"db":{"status":"error","ms":2001,"error":"timeout"}}}
```

- `error` は `timeout` / `unreachable` のみ（公開エンドポイントなので詳細は返さない）。詳細は `health_db_error` ログに出る
- Ollama はチェックしない（落ちても AI はルールベースの文面にフォールバックするため、API 全体を不健康扱いにしない）
- `Cache-Control: no-store` なので Caddy や CDN を挟んでも毎回サーバーまで届く

### UptimeRobot の設定（無料プランで可）

1. <https://uptimerobot.com> でアカウント作成 → **+ New monitor**
2. Monitor type: **HTTP(s) - Keyword**（ステータスコードに加えて本文も確認できる）
   - URL: `https://<API_DOMAIN>/api/v1/health`
   - Keyword: `"status":"ok"`、**Alert when keyword not exists**
   - Interval: 5 分（無料プランの最短）
3. Alert contacts にメール（＋任意で Slack / Discord の Webhook）を追加
4. 作成後、モニター詳細画面の **Response time** グラフで応答時間の推移を確認する。
   ふだんは数十 ms 程度。急に跳ね上がったら §2 の p95 と §5 のサーバー負荷を確認する
5. 任意: **Status page** を作るとチームで稼働状況を共有できる

> TestFlight テスト開始から審査完了までは、通知を止めないこと（implementation-checklist）。

代替: Better Stack Uptime、Healthchecks.io、Cronitor なども同じ URL を登録すればよい。

---

## 5. サーバーの CPU / メモリ / ディスク

Ollama を API・Postgres と同じ VPS に置くと、モデルのロードでメモリの大半を使う
（`gemma4:e2b` で約 8GB、`gemma3:1b` でも約 1GB）。メモリ不足で OOM Kill されたり、
スワップで API 全体が遅くなったりするので、ホストとコンテナ単位の使用量を見えるようにしておく。

### Netdata を起動

```bash
docker compose -f compose.yaml -f deploy/compose.prod.yaml -f deploy/compose.monitoring.yaml up -d
```

- ダッシュボードには認証がないため `127.0.0.1:19999` にだけ公開している。SSH トンネルで開く:

  ```bash
  ssh -L 19999:localhost:19999 <user>@<vps>   # → http://localhost:19999
  ```

- ホスト全体の CPU / RAM / ディスク / ネットワークに加え、`backend` / `db` / `ollama` コンテナごとの
  CPU・メモリも見られる（docker.sock を読み取り専用でマウントしてコンテナ名を表示）
- 使用メモリは 100〜200MB 程度。8GB の VPS でも問題ない
- Linux の VPS 用の設定。Docker Desktop（macOS / Windows）では `/:/host/root:ro,rslave` が
  `path / is mounted on / but it is not a shared or slave mount` で失敗する。手元で試すときは
  `,rslave` を外し、`/etc/*` と `/var/log` のマウントも外したオーバーライドを重ねる

### アラート通知

Netdata には RAM 不足・ディスク残量・CPU 高負荷・OOM Kill などのアラートが最初から入っている。
通知を受け取るには Netdata Cloud（無料）に接続する:

1. <https://app.netdata.cloud> でサインアップ → Space の **Connect Nodes** で token と room id を確認
2. リポジトリ直下の `.env` に `NETDATA_CLAIM_TOKEN` / `NETDATA_CLAIM_ROOMS` を設定（`deploy/.env.prod.example` 参照）
3. 上の `up -d` を再実行 → Cloud 側の通知設定でメール / Slack / Discord を選ぶ

特に見るべきもの:

| 指標 | 目安 | 対処 |
|---|---|---|
| RAM 使用率 | 常時 85% 超 | `OLLAMA_MODEL=gemma3:1b` に下げる / Ollama を別サーバーへ / VPS を増強 |
| OOM Kill | 1 回でも | `docker compose logs ollama` で `signal: killed` を確認 |
| ディスク残量 | 20% 未満 | `docker system df` → 古いイメージ・ビルドキャッシュを `docker image prune` |
| CPU | AI 生成中以外で常時 80% 超 | §2 の p95 と照らし合わせてボトルネックを探す |

### Netdata を入れない場合の簡易確認

```bash
docker stats --no-stream   # コンテナごとの CPU / メモリ
free -h                    # ホストのメモリ・スワップ
df -h /                    # ディスク残量
docker system df           # Docker が使っているディスク
```

---

## 6. エラー追跡・トレース（Sentry）

`backend/src/instrument.ts` で設定。`SENTRY_DSN` が未設定（または空）なら何もしないので、
ローカル開発やテストでは送信されない。

| 環境変数 | デフォルト | 内容 |
|---|---|---|
| `SENTRY_DSN` | なし（無効） | Sentry プロジェクトの DSN |
| `SENTRY_ENVIRONMENT` | `NODE_ENV` | Sentry 上の environment |
| `SENTRY_RELEASE` | なし | デプロイの識別子（git SHA 推奨） |
| `SENTRY_TRACES_SAMPLE_RATE` | `0.1` | トレースするリクエストの割合（0〜1） |

### 何が送られるか

- **エラー**: ルートで起きた 5xx・想定外の例外（4xx の `HttpError` は送らない）、
  キャッチされなかった例外・Promise の reject（バックグラウンドジョブを含む）
- **トレース**: サンプリングされたリクエストごとに、Express ミドルウェア・ルート・Prisma・`pg` の
  スパンが入る。どの処理で時間がかかったかを Sentry の **Performance / Traces** で確認できる。
  `/api/v1/health` は UptimeRobot のアクセスで枠を使い切らないようにトレースしない
- **送らないもの**: リクエストボディ（パスワード・メモ等）、Cookie、クエリ文字列、
  `Authorization` などのヘッダー、IP アドレス。ヘッダーは `user-agent` / `content-type` /
  `content-length` だけ

### 仕組み

OpenTelemetry で `http` / Express / Prisma を計測するため、アプリより先に読み込む必要がある。
`package.json` の `start` / `dev` で `node --import ./dist/instrument.js`（開発は `tsx watch --import ./src/instrument.ts`）
として先読みしている。`server.ts` から import すると ESM では間に合わないので、そうしないこと。

### 本番での設定手順

1. <https://sentry.io> でプロジェクトを作成（Platform: **Node.js / Express**）→ DSN をコピー
2. リポジトリ直下の `.env` に `SENTRY_DSN=…` を追加（`deploy/compose.prod.yaml` が backend に渡す）
3. デプロイ時にリリースを付ける:

   ```bash
   SENTRY_RELEASE=$(git rev-parse --short HEAD) \
     docker compose -f compose.yaml -f deploy/compose.prod.yaml up -d --build
   ```

4. Sentry の **Alerts** で「新しい issue が出たら通知」をメール / Slack に設定
5. 動作確認: 一時的に DB を止める（`docker compose stop db`）→ ログイン → 500 が Sentry に届くか確認 → `docker compose start db`

無料プラン（Developer）はエラー 5k / 月、トレースの上限もあるので、
トラフィックが増えたら `SENTRY_TRACES_SAMPLE_RATE` を下げる。
