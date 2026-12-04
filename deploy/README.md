# deploy/ — VPS への直接公開デプロイ

バックエンドを **VPS から直接** インターネットに公開するためのファイル群です
（Tailscale Funnel や Cloudflare Tunnel は使いません）。Caddy が Let's Encrypt
の証明書を自動取得して TLS を終端し、バックエンドへリバースプロキシします。
Postgres / Ollama / バックエンドの生ポート（3000）はホストに公開しなくなります。

| ファイル | 内容 |
| --- | --- |
| `Caddyfile` | Caddy の設定。サイトは環境変数の `{$API_DOMAIN}` 1 つだけで、`reverse_proxy backend:3000` と gzip 圧縮を行う。WebSocket（`/api/v1/realtime`）も追加設定なしでそのまま通る。 |
| `compose.prod.yaml` | Compose のオーバーレイ。`caddy`（80/443）を追加し、`backend` / `db` / `ollama` の `ports:` 公開を外し、`NODE_ENV=production` を強制する。 |
| `compose.monitoring.yaml` | 任意のオーバーレイ。Netdata でホストとコンテナごとの CPU / メモリ / ディスクを監視する（`127.0.0.1:19999` のみ公開）。手順は [`docs/deployment/monitoring.md`](../docs/deployment/monitoring.md) §5。 |
| `.env.prod.example` | **リポジトリ root** に `.env` としてコピーして使う（`backend/.env` ではない）。`API_DOMAIN`・`NODE_ENV`・`OLLAMA_MODEL`・`OLLAMA_TIMEOUT_MS`、任意で `POSTGRES_PASSWORD` を設定する。 |

## 使い方

```bash
# VPS 上、リポジトリ root で
cp deploy/.env.prod.example .env
$EDITOR .env                      # API_DOMAIN を設定（必要に応じて OLLAMA_MODEL・DB パスワードも）

docker compose -f compose.yaml -f deploy/compose.prod.yaml up -d --build
docker compose -f compose.yaml -f deploy/compose.prod.yaml logs -f caddy
```

Caddy のログに `certificate obtained successfully` が出るまで待ってから、
VPS **以外** のマシンで確認します。

```bash
curl https://<API_DOMAIN>/api/v1/health     # -> {"status":"ok",...}
```

`-k` を付けずに通れば証明書は有効です。

DNS・ファイアウォール・確認手順・撤収・セキュリティ上の注意を含む詳しい手順は
[`docs/deployment/split-deployment.md` §2 案 C](../docs/deployment/split-deployment.md)
を参照してください。

## `.env` の注意点

- `API_DOMAIN`: Web / ネイティブアプリが叩く公開 API のホスト名。Caddy はこの名前
  ちょうどに対して証明書を取得します。独自ドメインがない場合は
  `<VPS_PUBLIC_IP>.sslip.io`（例: `203.0.113.10.sslip.io`）が使えます。
- `NODE_ENV=production`: 開発用の機能（`GET /auth/debug`、レスポンスへのリセット
  トークン同梱など）を無効化します。
- `OLLAMA_MODEL`: 8GB の VPS では小さいモデル（`gemma3:1b` など）にしてください。
  `gemma4:e2b`（約 7GB）はメモリ不足（OOM）になります。Ollama 自体を使わない選択肢もあります。
- `POSTGRES_PASSWORD`: compose のデフォルトから **変更を強く推奨** します。
  変更する場合は `compose.yaml` の backend サービスの `DATABASE_URL` も合わせて
  更新するか、`${POSTGRES_PASSWORD}` を参照するようにしてください。

## 前提条件

- `API_DOMAIN` の A レコードが VPS の公開 IP を向いていること
  （`<VPS_IP>.sslip.io` を使う場合は DNS 設定不要）。
- VPS のファイアウォール **と** クラウド事業者のセキュリティグループの両方で、
  受信 TCP **80** と **443** を開けていること。80 番は ACME の HTTP-01 チャレンジに必須です。
- `ports: !reset []` を使うため Docker Compose **v2.24.0 以上** が必要です。
  それより古い Compose の場合は、代わりに `compose.yaml` を直接編集し、
  `"5432:5432"` → `"127.0.0.1:5432:5432"`、`"11434:11434"` → `"127.0.0.1:11434:11434"`
  に変更し、backend の `"3000:3000"` マッピングを削除してください。

## 一時的なデプロイの撤収

短期間のデモ / ステージングサーバー専用です。**本番環境では絶対に実行しないでください。**
本番公開の前には
[`docs/deployment/split-deployment.md`](../docs/deployment/split-deployment.md) §2 C-6
の本番公開チェックリストをすべて満たしてください。

```bash
docker compose -f compose.yaml -f deploy/compose.prod.yaml down
sudo ufw deny 80/tcp && sudo ufw deny 443/tcp
```
