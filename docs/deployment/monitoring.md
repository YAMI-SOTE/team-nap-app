# 監視・計測（Observability）

本番サーバーの「遅い」「落ちた」「エラーが出た」に気づくための仕組みをまとめる。

| 何を見るか | 仕組み | 節 |
|---|---|---|
| リクエストごとの応答時間 | `request-logger.middleware.ts` の JSON ログ | §1 |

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
