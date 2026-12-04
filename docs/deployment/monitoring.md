# 監視・計測（Observability）

本番サーバーの「遅い」「落ちた」「エラーが出た」に気づくための仕組みをまとめる。

| 何を見るか | 仕組み | 節 |
|---|---|---|
| リクエストごとの応答時間 | `request-logger.middleware.ts` の JSON ログ | §1 |
| ルート別 p50 / p95 | `scripts/latency-report.mjs`（または jq） | §2 |
| 遅い DB クエリ | Prisma の `slow_query` 警告ログ | §3 |
| 死活・応答時間 | `GET /api/v1/health` + UptimeRobot | §4 |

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
