# Docker イメージのサイズ

| イメージ | 以前 | 現在 | 変更 |
|---|---|---|---|
| `backend` | 1.2GB | 464MB | マルチステージ化。本番依存だけを入れる |
| `migrate`（新規） | — | 1.2GB | マイグレーション / シード用。サーバーには常駐しない |
| `ollama` | 7.2GB（`ollama/ollama:latest`） | 244MB | CPU 専用。CUDA / Jetson ライブラリを除外 |

数値は Docker Desktop の `docker images` 表示（展開後のディスク使用量）。

## backend（`backend/Dockerfile`）

3 つのステージに分けている。

| ステージ | 中身 | 使い道 |
|---|---|---|
| `build` | 全依存（TypeScript・Prisma CLI・tsx）+ ソース | `prisma generate` と `tsc` で `dist/` を作る |
| `migrate` | `build` と同じ | `migrate` サービス。`prisma migrate deploy` して終了 |
| 最終 | 本番依存 + `dist/` + 生成済み Prisma Client | API サーバー（`backend` サービス） |

- 以前は `npm start` が起動のたびに `prisma migrate deploy` を実行していたため、Prisma CLI（約 200MB）を
  サーバーのイメージに入れる必要があった。マイグレーションを `migrate` サービスに移したので不要になった。
- 本番依存は `npm ci --omit=dev --omit=optional`。`@prisma/client` が `prisma` / `typescript` を
  optional peer にしているため、npm は Prisma CLI 一式を `devOptional` 扱いにし、`--omit=dev` だけでは残る。
- コンテナは `node` ユーザーで動く（root ではない）。

### 起動順（`compose.yaml`）

```text
db (healthy) → migrate (正常終了) → backend
```

`migrate` は `up` のたびに走る。新しいマイグレーションがなければ
`No pending migrations to apply.` を出して約 1 秒で終わる。失敗すると `backend` は起動しない
（`docker compose logs migrate` で確認）。

### コマンドの変更

| 用途 | コマンド |
|---|---|
| シード投入 | `docker compose run --rm migrate npm run db:seed` |
| 審査員アカウントだけ | `docker compose run --rm migrate npm run db:seed:judges` |
| マイグレーションだけ再実行 | `docker compose run --rm migrate` |

`docker compose exec backend npm run db:seed` は使えない（backend イメージに tsx と Prisma CLI がない）。
ローカル（Docker なし）の `npm start` / `npm run db:*` は従来どおり。

## ollama（`ollama/Dockerfile`）

公式イメージの `/usr/lib/ollama/cuda_*`（NVIDIA CUDA v12 / v13、Jetson 用）を削除し、
同じ `ollama` バイナリと CPU 用ライブラリを素の Ubuntu 24.04 に載せている。
サーバーに GPU がないので、Ollama はこれらを一度も読み込んでいなかった。
モデルは従来どおり `ollama_data` ボリュームにあり、作り直しは不要。

- Ollama の更新: `docker compose build --pull ollama ollama-pull`（`latest` はキャッシュされるため）
- GPU のあるサーバーに移す場合は、`compose.yaml` の `ollama` / `ollama-pull` を
  `image: ollama/ollama:latest` に戻す
