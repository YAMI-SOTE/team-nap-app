# backend

Express 5 + TypeScript（ESM / NodeNext）+ Prisma 7 + PostgreSQL 17。詳細は `docs/design/backend.md` と `docs/design/db.md`。

## 構成

- `routes` → `controllers` → `services` → Prisma / Ollama の順に呼ぶ。controller にロジックを書かない。
- 入力は `src/schemas/` の zod で検証する。
- エラーは `HttpError` を投げる。ユーザーに見せる日本語は、zod のメッセージか `HttpError` の第 2 引数に書く。
- `process.env` を読むのは `src/config/env.ts` だけ。
- 相対 import には `.js` を付ける。
- 操作するユーザーは、必ずセッションの `userId` から取る。リクエストの id を信用しない。

## 変更するとき

- スキーマを変えたら `npm run db:migrate` でマイグレーションを作り、一緒にコミットする。適用済みのマイグレーションは書き換えない。
- レスポンスの型を変えたら、`mobile/src/types/api.ts` も同じ PR で直す（自動生成ではない）。
- 日付と時刻は `src/lib/datetime.ts` を使う。
- 在席の判定は `deriveMemberStatus` だけで行う。画面ごとに判定を作らない。
- 仮眠スコアは `src/lib/rest-score.ts` だけで計算する。個人、チーム、ランキング、週次通知が同じ式を使う。

## はまりやすい点

- 在席ハブ（`src/realtime/hub.ts`）はメモリ上にある。サーバー 1 台が前提。
- `NapSession` は予定時刻を過ぎると `src/jobs/nap-end.job.ts` が消す。仮眠の状態を足すときは必ず見る。
- 外部サービス（Ollama、Google、Expo Push）は失敗する前提で書く。失敗しても 5xx を返さない。
