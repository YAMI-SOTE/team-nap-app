# Team Nap ドキュメント

Team Nap の設計・手順ドキュメントの索引。目的別にフォルダを分けています。

```text
docs/
├── README.md        ← この索引
├── product/         何を作るか（要件・画面フロー）
├── design/          どう作られているか（構成・API・DB・各機能の設計）
├── development/     開発の進め方（環境構築・コミットルール・依存管理）
├── testing/         テストの仕方（手順・実機・テストアカウント）
└── deployment/      公開・本番運用（サーバー公開・本番チェックリスト）
```

## はじめての人へ（読む順番）

1. [product/product-philosophy.md](./product/product-philosophy.md) — なぜ・誰のために作るか
2. [product/requirements.md](./product/requirements.md) — このアプリが何をするか
3. [design/architecture.md](./design/architecture.md) — 全体の構成
4. [development/setup.md](./development/setup.md) — 手元で動かす
5. [testing/test-account.md](./testing/test-account.md) — ログインして触ってみる
6. [development/commit-conventions.md](./development/commit-conventions.md) — コミット・PR を出す前に

## やりたいことから探す

| やりたいこと | 見るドキュメント |
| --- | --- |
| 手元で起動したい / 起動しない | [development/setup.md](./development/setup.md) |
| API を追加・変更したい | [design/backend.md](./design/backend.md) → [design/architecture.md](./design/architecture.md) |
| DB のテーブルを変えたい | [design/db.md](./design/db.md) |
| 画面の流れを知りたい | [product/core-user-flow.md](./product/core-user-flow.md) |
| 動作確認したい | [testing/testing-guide.md](./testing/testing-guide.md) |
| 実機・複数端末で試したい | [testing/device-testing.md](./testing/device-testing.md) |
| アプリの速さ・クラッシュを測りたい | [testing/performance-testing.md](./testing/performance-testing.md) |
| サーバーを公開・本番に出したい | [deployment/split-deployment.md](./deployment/split-deployment.md)（本番チェックリストは §2 C-6） |
| 残っているタスクを知りたい | [product/requirements.md §8](./product/requirements.md#8-未確定今後の検討)、[development/implementation-checklist.md](./development/implementation-checklist.md) |
| リポジトリ全体を点検したい | [development/implementation-checklist.md](./development/implementation-checklist.md) |

---

## product/ — 何を作るか

| ドキュメント | 内容 |
| --- | --- |
| [product-philosophy.md](./product/product-philosophy.md) | **ドラフト** — 背景・課題・ビジョン・提供価値・設計方針・プロダクトゴール・ターゲットとペルソナ・外部フィードバック |
| [requirements.md](./product/requirements.md) | **ドラフト** — スコープ・機能要件（API とアプリの利用可否）/ 非機能要件・前提・残タスク |
| [core-user-flow.md](./product/core-user-flow.md) | **ドラフト** — 画面マップと主要フロー（初回 / コアループ / チーム / 通知 / 統計 / 設定） |

## design/ — どう作られているか

| ドキュメント | 内容 |
| --- | --- |
| [architecture.md](./design/architecture.md) | **全体像。** システム構成、Backend レイヤリング、Mobile 構成、データモデル一覧 |
| [backend.md](./design/backend.md) | Backend API（エンドポイント、リクエストフロー、API フロートレース、追加手順） |
| [db.md](./design/db.md) | Prisma スキーマの各テーブル、ER 図、マイグレーション、運用ルール |
| [auth.md](./design/auth.md) | 認証・セッション・パスワード再設定・オンボーディング |
| [team-feature.md](./design/team-feature.md) | チーム機能（作成 / 参加 / 在席 / ナッジ / 提案 / WebSocket / メンバー管理） |
| [notifications.md](./design/notifications.md) | 通知フィード（Postgres 永続化）と Expo プッシュ通知 |
| [settings-architecture.md](./design/settings-architecture.md) | 設定タブの Screen ↔ hook ↔ API ↔ `Onboarding` 行の対応 |
| [google-integration.md](./design/google-integration.md) | Google ログイン ＋ Google カレンダー連携（設計と Google Cloud Console の設定） |
| [ai-development.md](./design/ai-development.md) | AI コメント生成（Ollama / Gemma）の構成と編集ポイント。プロンプトは [`llm/`](../llm/llm.md) |

## development/ — 開発の進め方

| ドキュメント | 内容 |
| --- | --- |
| [setup.md](./development/setup.md) | 環境構築・起動（ローカル / Docker）、環境変数、トラブルシュート、VPS への配置 |
| [build-ecosystem.md](./development/build-ecosystem.md) | Expo / Metro / Expo Go / EAS / Web ビルドの関係と、`EXPO_PUBLIC_API_URL` で Backend（ローカル / VPS）につながる仕組み |
| [commit-conventions.md](./development/commit-conventions.md) | コミットメッセージと PR タイトルのルール |
| [dependency-security.md](./development/dependency-security.md) | `npm audit` の対応方針・`overrides`・残存脆弱性の受容理由 |
| [implementation-checklist.md](./development/implementation-checklist.md) | リポジトリ全体の実装点検チェックリスト（Claude Code への依頼文つき）と、2026-09 時点の点検結果・残タスク |

## testing/ — テストの仕方

| ドキュメント | 内容 |
| --- | --- |
| [testing-guide.md](./testing/testing-guide.md) | 機能ごとの手動確認手順 |
| [device-testing.md](./testing/device-testing.md) | iPhone / Android 実機・複数アカウントでのテスト、テスター向けのリンク配布 |
| [test-account.md](./testing/test-account.md) | シードのテストアカウント（開発・デモ専用）と、ストア審査用アカウントの作り方 |
| [performance-testing.md](./testing/performance-testing.md) | アプリのパフォーマンス計測（Sentry・Perf Monitor・Profiler・Instruments・リリース後の Organizer） |

## deployment/ — 公開・本番運用

| ドキュメント | 内容 |
| --- | --- |
| [split-deployment.md](./deployment/split-deployment.md) | API（VPS）の公開構成、**本番公開チェックリスト**、リリース ランブック（Vercel でのフロント公開は不採用・参考） |
| [frontend-release.md](./deployment/frontend-release.md) | iOS アプリのリリース手順（EAS Build → EAS Submit → TestFlight → 審査 → 公開）、署名・環境変数・チェックリスト |
| [sentry.md](./deployment/sentry.md) | Sentry とは何か、何をどこに設定するか（サーバーへのインストール不要）、Organization / Project の構成と日々の見方 |
| [`deploy/README.md`](../deploy/README.md) | VPS に Caddy で直接公開するための設定ファイル一式（英語） |

---

## 前提（共通の約束事）

これらは各ドキュメントで繰り返さない。

- **モノレポだが npm workspaces ではない。** 依存は `backend/` と `mobile/` で
  別々に `npm install`。**ルートに `package.json` は無い**（`npm` 系は必ず
  `backend/` か `mobile/` の中で実行する）。
- **Mobile は DB / Ollama に直接触れない。** すべて Backend API（`/api/v1`）経由。
- **認証はグローバル。** `/health` と `/auth/{signup,login,password-reset/*}`
  以外の全 `/api/v1` ルートが `Authorization: Bearer <token>` 必須
  （`routes/index.ts` で一括）。呼び出しユーザーは常にセッションの `userId`。
- **エラーは日本語。** `HttpError` を throw → `errorHandler` が
  `{ error, details }` に整形。
- **「今週」= カレンダー週（日曜〜土曜）。** ローリング 7 日でも月曜始まりでもない
  （`lib/datetime.ts` の `calendarWeek`）。
- **型の契約は手動同期。** Backend の `export type` と
  `mobile/src/types/api.ts` に同じ形を持つ。変更時は両方直す。
- Google 連携は実 OAuth。未設定・未連携のときだけカレンダー同期がサンプル 1 週間分の
  取り込みにフォールバックする（デモ用。本番リリース前に無効化が必要）。
- **シードアカウントは開発・デモ専用。** 本番 DB には投入しない
  （[test-account.md](./testing/test-account.md)）。

## ドキュメントを追加・変更するとき

- 上の 5 フォルダのどれかに置き、**この索引に 1 行追加**する。
- 他のドキュメントへのリンクは相対パスで書く（例: `../design/db.md`）。
- 実装と食い違ったら実装を正としてドキュメントを直す。古くなった点検結果や
  一時的なメモはリポジトリに残さない（残タスクは requirements.md §8 へ。リポジトリ
  全体の点検は implementation-checklist.md を使う）。
