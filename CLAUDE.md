# Team Nap

チームで短い仮眠を当たり前にするアプリ。Expo（React Native）の `mobile/` と、Express 5 + Prisma + PostgreSQL の `backend/`。AI コメントは Ollama（Gemma）。v1 は iOS（App Store）だけに公開する。

## 作業の前に読むもの

| 作業 | 読むもの |
| --- | --- |
| 機能を作る・変える | `docs/product/requirements.md` の該当 FR、`docs/product/product-philosophy.md` §5（D1〜D8） |
| 画面の流れに関わる変更 | `docs/product/core-user-flow.md` |
| 仮眠タイマー・提案・誘い・評価の修正 | `docs/development/core-flow-fixes.md` のタスク |
| 残タスクを探す | `docs/development/implementation-checklist.md`「残タスク」 |
| API・DB・通知・認証 | `docs/design/` の該当ファイル |

ドキュメントとコードが食い違うときは、コードを正とする。食い違いは報告する。

## コマンド

ルートに `package.json` は無い。`npm` は必ず `backend/` か `mobile/` の中で実行する。

```bash
docker compose up -d db ollama          # DB と AI だけ起動
cd backend && npm run db:generate && npm run db:migrate && npm run dev
cd backend && npm run typecheck && DATABASE_URL=postgresql://x:x@localhost:5432/x npm test
cd mobile  && npx tsc --noEmit          # mobile にテスト環境は無い
cd mobile  && npx expo start
```

## 進め方

1. 該当コードを読み、現状を `ファイル:行` で示す。
2. 変更するファイルと手順を短く示し、了承を得てから書く。
3. 頼まれた範囲だけを変える。気づいた別の問題は直さずに報告する。
4. 変更した側の型チェックを通す。backend を変えたらテストも通し、ロジックには `*.test.ts` を足す。
5. 仕様が変わったら、同じ PR で `docs/` も直す。
6. 実機でしか確かめられないことは「未確認」と書き、確認手順を PR に残す。

## Git

- `main` に直接コミットしない。1 タスク 1 PR。ブランチ名は `feat/…` `fix/…` `docs/…`。
- コミットと PR タイトルは `<種類>: <要約>`。種類は feat / fix / perf / refactor / docs / build / ci / revert / chore。CI が検査する。
- `.env`、鍵、トークンをコミットしない。
- 本番 DB に `npm run db:seed` と `npm run db:reset` を実行しない。

## プロダクトの約束

- **量より質。** 回数を増やすほど得をする仕組みを作らない。仮眠は 30 分まで。
- **監視しない。** 個人の仮眠記録、起き遅れ、評価は本人だけに見せる。チームには在席状況と集計だけを出す。
- **断りやすくする。** 誘いを断ったことを相手に知らせない。
- **測っていないものを見せない。** 未入力は「未評価」とし、既定値で埋めない。
- **AI は補助。** Ollama が落ちていても、定型文とルールで全機能が動く。

## 言葉と日付

- 画面の文言、エラー、ドキュメントは日本語。機能名は「仮眠」で統一する（「休息」「休憩」にしない）。コード上の名前は `rest` のまま。
- 時刻は JST 固定。「今週」は日曜から土曜。
