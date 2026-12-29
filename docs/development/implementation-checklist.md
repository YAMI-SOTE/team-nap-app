# Team Nap 実装確認チェックリスト

> **Claude Code への依頼文（このファイルを渡すときに冒頭へ付ける）**
>
> ```text
> このRepository全体を確認し、以下のチェックリストに基づいて現在の実装状況を評価してください。
> 推測で「実装済み」と判断せず、必ず実際のFile・Config・Command結果を根拠にしてください。
> 可能な確認Commandは実行し、破壊的変更は行わず、まずAssessmentのみを行ってください。
> 最後にP0〜P3でRemaining Tasksを整理し、次に作成すべきGitHub Issuesを提案してください。
> ```
>
> 特に **「まずAssessmentのみ。勝手に修正しない」** を守ること。いきなり全体を
> 修正させず、まず現状評価 → Issue単位で実装、の順に進める。

## リリース計画（App Store / iOS・2026-12 時点）

| 日付 | マイルストーン |
| --- | --- |
| 12/7（月） | 機能範囲とデプロイ方針を決定（Google ログイン / iPad / AI を v1 に入れるか、VPS・ドメイン・メール送信） |
| 12/18（金） | 初回 TestFlight ビルド（ビルド → 配信の流れの確認） |
| **12/20（日）** | **実装の締め切り**（すべて main にマージ） |
| **12/21（月）** | **タスクフリーズ。** 以降は新しいタスク・機能を入れない。TestFlight のテストで見つかったバグ修正だけ |
| 12/30（水） | 最終ビルド（リリース候補）を TestFlight へ |
| **12/31（木）** | **「提出できる状態」**: 最終ビルドが §25 のテストを通過 / 本番サーバー稼働・監視済み / App Store Connect 入力済み |
| **2027 年 1 月** | Apple の年末休止明けに **審査へ提出** → 承認後に公開 |

- 対象は **iOS（App Store）のみ**。Web 版と Android（Google Play）は今回のリリース対象外（Vercel は最終的なデプロイ構成に含めない）。
- リリースに必須の項目は §25「App Store リリース準備」と、下の「残タスク」の **P1**。
- 12/14 の時点で 12/20 までに終わらないタスクは v1 から外し、リリース後に回す。

## 目的

このチェックリストは、現在の Team Nap リポジトリについて以下を確認するために使用する。

1. 現在どこまで実装されているか確認する
2. Architecture / README / Database設計との整合性を確認する
3. 未実装・未検証の項目を洗い出す
4. 次に着手すべきIssue候補を整理する
5. Build / Docker / Prisma / Expo が正常に動作するか検証する

確認結果については、各項目を以下の形式で記録すること。

- [x] 実装済み・確認済み
- [ ] 未実装
- [~] 一部実装済み
- [!] 問題あり

必要に応じて各項目の下に以下を追記する。

```text
Status:
Evidence:
Problem:
Next Action:
```

---

## このリポジトリの実態（チェック時の対応表）

以下のチェックリストは一般的な命名で書いてある。**このリポジトリでの実体は
次のとおり**なので、確認時はこの対応で読み替える。

| チェックリストの名称 | このリポジトリでの実体 |
| --- | --- |
| `Schedule` モデル | `CalendarEvent`（`backend/prisma/schema.prisma`。per-user・Postgres 永続化。Google カレンダー取り込みあり） |
| `SleepSetting` モデル | 専用モデルなし。`Onboarding` 行の `bedtime` / `wakeTime` / `napCutoffHour` 列 |
| `RestSession` モデル | `NapRecord`（仮眠 1 回 = 1 行、`aiAdvice` 込み） |
| `RestRecommendation` モデル | 未実装（`rest-decision.service` はルールエンジンで存在するが履歴テーブルは無い） |
| `TeamMember` モデル | `TeamMembership`（`@@unique([teamId, userId])` + `@@unique([userId])`） |
| `/health` | `GET /api/v1/health` → `{ status, service: "team-nap-api", timestamp }` |
| `docs/architecture.md` | `docs/design/architecture.md`（全体構成。docs は目的別フォルダに整理済み → `docs/README.md`） |
| `docs/api.md` | `docs/design/backend.md`（API 全体）/ `docs/design/auth.md`（認証・オンボーディング API） |
| `docs/database.md` | `docs/design/db.md` |
| `docs/use-case.md` | `docs/product/core-user-flow.md`（画面遷移）/ `docs/testing/testing-guide.md`（手動検証手順） |
| llama.cpp + Gemma 3 1B | **Ollama**。既定モデル `gemma4:e2b`（日本語重視。~8GB/2CPU 必要。軽量にするなら `gemma3:1b`）。`OLLAMA_URL` / `OLLAMA_MODEL` / `OLLAMA_TIMEOUT_MS`（既定 60s）、`callGemma` は `keep_alive:"30m"`。`backend/src/services/ai.service.ts` に集約。`llm/` は `llm.md` ＋ `prompts/{personal,team}.txt` のみ |

現行モデル一覧（12）: `User` / `Session` / `PasswordResetToken` / `Onboarding` /
`NapRecord` / `NapSession` / `CalendarEvent` / `Notification` / `PushToken` /
`GoogleAccount` / `Team` / `TeamMembership` + enum `MemberActivity`。マイグレーション 15 本
（#52 `notifications_feed` / #54 `nap_sessions` / #55 `push_tokens` / `team_last_seen` / `google_account` を含む）。

---

## 直近の対応状況（2026-09-03 時点）

初回点検（PR #41）以降に片付いたもの／残っているもの。詳細は各 PR。

### 解決済み

- **expo-doctor 3 失敗 → 21/21 pass**
  - app.json の `splash` を `expo-splash-screen` プラグインへ移設（PR #43）
  - `expo-font` を直接依存に追加（PR #43）
  - `expo` / `expo-router` / `expo-linking` / `expo-secure-store` / `expo-constants` を SDK 57 パッチ版へ（PR #46）
- **AI（Ollama）が実際に生成する状態に**（PR #44 / #47 / #51）
  - 既定モデルを `gemma4:e2b`（日本語重視・~8GB/2CPU、PR #51）に。RAM が足りないホストは `OLLAMA_MODEL=gemma3:1b`
  - `callGemma` に `keep_alive:"30m"`、`OLLAMA_TIMEOUT_MS`（既定 60s）を env 化
  - `/ai/personal-comment` `/ai/team-comment` も失敗時フォールバック（旧: 502）
  - `docker compose up` で end-to-end 検証済み（`ollama list` にモデル / `/ai/personal-comment` が生成文 / Home headline が canned と変わる / `POST /naps` の `aiAdvice` が Gemma 出力）
- **チームの数値が実データに**（PR #50）
  - `lib/rest-score.ts` に仮眠スコア式を集約。`services/team-nap-stats.service.ts` の
    `aggregateTeamWeek()` / `teamWeek()` が週次 per-member 集計を提供
  - `team.service` の `rankingSnapshot` / `teamSummarySnapshot`、`home.service` の
    固定 `teamScore`、`stats.service.getTeamStats` のゼロ埋めをすべて `NapRecord` 由来に置換
  - サンプルチームで `/teams/ranking` が実メンバー・実スコアを返すことを確認
- **通知フィードを Postgres 永続化**（PR #52）
  - `Notification` モデル + migration `20260903093642_notifications_feed`
  - `notifications.service` は Prisma 化。`createdAt` から相対ラベル / today・earlier を都度導出
  - welcome は初回読み込み時に lazy seed。ナッジ→再起動→`GET /notifications` に残ることを確認
- **ライブ仮眠セッション → メンバー詳細の「あと◯分」**（PR #54）
  - `NapSession` モデル（`userId @unique`）+ migration `20260903135854_nap_sessions`
  - `PUT/DELETE /rest/session`、`member.service` が `nap` を実データ化、`createNap` で掃除
- **Expo プッシュ通知**（PR #55）
  - `PushToken` モデル + migration `20260903141120_push_tokens`
  - `POST/DELETE /notifications/token`、`addNotification` から Expo Push API へ送信
    （`Onboarding.notificationsEnabled` でオプトイン、`DeviceNotRegistered` は掃除）
  - mobile: `expo-notifications` + `expo-device`、`AuthContext` で登録/解除
- **ドキュメント**：`docs/architecture.md` 追加（#42）、`docs/device-testing.md` 追加（#45）、
  `docs/setup.md` にトラブルシュート + VPS デプロイ節（#53）、
  **docs 全体を整理** — `docs/README.md`（索引）新設、`backend/README*.md` を
  `docs/backend.md` へ移動、`docs/notifications.md` 新設、各ドキュメントの重複削除と
  実装状況の反映

### 直近で解消した項目

| 項目 | どう解消したか |
| --- | --- |
| 在席に本当の "offline" が無い | `deriveStatus` が socket 接続を第一根拠、`lastSeenAt` を減衰フォールバックにして 作業中 / 仮眠中 / オフライン を導出。20 秒ごとの sweep が変化時のみ push するので減衰が実際に画面へ届く。[team-feature.md §11](../design/team-feature.md) |
| Home の AI がコールドモデルで最大 60 秒待つ | `GET /home/summary` がモデルを待たなくなった。3 通りしかない文言をキャッシュし、生成は背景で回す。実測 1.1–1.8s → 0.02s |
| 通知がリロードしないと出ない（Web では実質届かない） | realtime に `notification` フレームを追加。通知権限もプッシュ基盤も不要 |
| `nap_ended` / `weekly_review` が型とアイコンだけで producer 不在 | 端末側ローカルアラーム + `nap-end.job` / `weekly-review.job` を追加 |
| メンバー詳細の「あと◯分」が固まったまま | `invalidate` で再取得 + 30 秒ごとにローカルで減算 |

### 残タスク（優先度つき・2026-12-03 更新）

**P1 = App Store リリースに必須（12/20 までに完了）。** 詳細と日程は §25。

| 優先 | 項目 | 参照 |
| --- | --- | --- |
| P1 | **パスワード再設定メールが送られない** — `password-reset.service.ts` はトークンを `console.log` に出すだけ（ログを読める人なら誰でも再設定できる）。メール送信サービスを入れ、ログ出力をやめる | §22 |
| P1 | **DB パスワードが `compose.yaml` に直書き**（`teamnap_dev`）— 環境変数で渡せるようにする | §12 / §22 |
| P1 | **レート制限なし** — `/auth/login`・`/auth/signup`・`/auth/password-reset/request` に `express-rate-limit` | §22 |
| P1 | **`(dev)/ai-test` 画面が本番バンドルに入る** — `__DEV__` ガード or 削除 | §25 |
| P1 | **Google 未連携時のサンプル予定取り込み**（`google-calendar-sample.ts`）— 本番では無効化（ダミーデータ扱いでリジェクトの恐れ） | §25 |
| P1 | **`ensureUser` / `DEV_USER_ID` / `currentUserId()` の削除**（現行経路では未到達の旧開発用コード） | §22 |
| P1 | **Sign in with Apple**（Google ログインを v1 で出す場合のみ。Apple ガイドライン 4.8）— 出さない場合は Google ログインを UI から隠す | §25 |
| P1 | **プッシュ通知の APNs キー登録**（`eas credentials`）と TestFlight での配信確認 — コードは実装済み、EAS project id も `app.json` に設定済み | [notifications.md](../design/notifications.md) |
| P1 | **通知の個別トグルが効かない** — 設定画面の 4 つのトグル（`notifyNapSuggestion` / `notifyNapEnd` / `notifyTeamNapSuggestion` / `notifyWakeSupport`）は保存されるだけで、`addNotification`・プッシュ送信のどこからも参照されていない。OFF にしても通知が届く | [requirements.md](../product/requirements.md) §5 FR-Z9 / FR-C4 |
| P1 | **起床サポートを OFF にできない** — `TeamMembership.wakeAssistEnabled` を変える API・画面が無く常に ON。設定画面の「メンバーからの起床サポート」は別の値（`notifyWakeSupport`）を保存するだけ。トグルを `wakeAssistEnabled` に統合する | [requirements.md](../product/requirements.md) §5 FR-T9 |
| P1 | **本番インフラ** — VPS・ドメイン・HTTPS（Caddy 設定済み）・バックアップ・死活監視・エラー追跡 | [split-deployment.md](../deployment/split-deployment.md) §2 C-6 |
| P2 | **CI が無い** — PR ごとに backend `tsc`/`test`、mobile `tsc` を回す GitHub Actions（現状は PR タイトル検査のみ）。**テストは `DATABASE_URL` が必須**（値はダミーで可）なので CI の env に設定する | §2 / §6 |
| P2 | **パスワード変更画面が無い** — アカウント画面の「パスワードを変更」は再設定フローへ移るだけ。API（`/auth/password`）は実装済みなので、それを呼ぶ画面を作る（今はメール送信が無いため本番で変更できない） | [requirements.md](../product/requirements.md) §5 FR-A8 |
| P2 | **他端末のログアウト（`logout-others`）の画面が無い** — 「1 アカウント = 1 端末」で締め出されたとき、メール送信が無いと元の端末以外から復帰できない | [requirements.md](../product/requirements.md) §5 FR-A6 |
| P2 | `helmet` なし / CORS 全開放 — iOS アプリには影響しないので、Web 版を公開するときに対応 | §22 |
| P2 | チーム共通の空きスロット交差計算が無い — `getNextFreeSlot` は呼び出しユーザー基準まで。自動チーム提案の前提。**v1 の仮眠判定ロジック改善に含める** | 追加分 |
| P2 | **英語 UI** — 画面の文言・通知・エラーメッセージ・AI コメントを日本語 / 英語の 2 言語に対応（英国のユーザー向け）。タイムゾーン（現状 JST 固定）の扱いも決める（[requirements.md](../product/requirements.md) §2.2） | — |
| P2 | 仮眠スコアに文脈が無い（「先週より」が回数比較、集中度 before = 50 固定など）— v1 は表示の誤解をなくす最小限、式の見直しはリリース後 | §21 |
| P3 | `RestRecommendation` 永続化（提案履歴・受諾フラグのテーブル。`decideRestTiming` は動くが履歴なし） | §21 |
| P2 | `napCutoffHour`（設定値）が `decideRestTiming` に未反映 — **v1 の仮眠判定ロジック改善に含める**（[requirements.md](../product/requirements.md) §2.2） | — |
| P3 | root `LICENSE` が空（0 バイト） | §1 |
| P3 | チームスコアの評価（good / normal / needs_improvement）を API は返すが、画面で使っていない — 表示するか、要件から外す | [requirements.md](../product/requirements.md) §5 FR-H5 |
| P3 | 参加・公開範囲を本人が選べる機能（誘いを断る、在席・仮眠状況を見せない、ランキングに参加しない）とランキングの見せ方 — プロダクト方針 D8。リリース後 | [requirements.md](../product/requirements.md) §8 #18 / #19 |
| P3 | 既定 `gemma4:e2b` は ~8GB RAM / 2CPU 必要。足りないホストは `OLLAMA_MODEL=gemma3:1b`（日本語やや粗い） | 対応表 |
| P3 | `sanitizeModelOutput` が接頭辞リーク（「【コメント】…」）を除去しない — `^【.*?】` を strip（要再確認） | 追加分 |
| P3 | mobile 側のテストが無い（`mobile/` に test runner 未設定） | 追加分 |
| P3 | WebSocket 在席と定期ジョブが単一プロセス前提（`realtime/hub.ts` はメモリ、ジョブは backend プロセス内）— v1 はサーバー 1 台で運用 | 追加分 |

**コアユーザーフローの要修正 5 か所**（2026-12-24 時点の main をコードで確認。実機では未確認）。番号は図と同じで、直す順。フロー全体は [core-user-flow.md](../product/core-user-flow.md)。

<p align="center">
  <img src="../images/core-user-flow-issues.svg" alt="コアユーザーフローの要修正 5 か所: 1 仮眠タイマーが画面ロックで止まる、2 仮眠の提案が 13:00〜16:00 だけでチーム未所属には出ない、3 仮眠の誘いをタップしても既読になるだけ、4 評価を飛ばしても星 4・集中度 4 で保存される、5 オンボーディングでカレンダーが連携されない" width="860" />
</p>

| 番号 | 問題 | 該当ファイル | 優先度(案) |
| --- | --- | --- | --- |
| 1 | **仮眠タイマーが画面ロックで止まる** — 残り時間を 1 秒ごとの `setInterval` で減らすだけで、復帰時に実時刻から計算し直さない。アラームは鳴るが残り時間は進んでおらず、「終了」を押すと実際より短い時間で記録される（1 分未満は保存されない） | `mobile/src/features/rest/RestScreen.tsx` | P1 |
| 2 | **仮眠の提案が出る条件が狭い** — 2 点以上で提案だが、現在時刻が 13:00〜16:00 でないと最大 1 点。チーム未所属のホーム（`HomeNoTeamView`）には提案カード自体が無い | `backend/src/services/rest-decision.service.ts`<br>`mobile/src/features/home/HomeScreen.tsx`<br>`mobile/src/features/home/HomeNoTeamView.tsx` | P2 |
| 3 | **仮眠の誘いをタップしても既読になるだけ** — 通知の種類に関係なく `markRead` を呼ぶだけで、タイマーへの導線も参加・返事の操作も無い | `mobile/src/features/notifications/NotificationsScreen.tsx` | P2 |
| 4 | **「あとで入力する」でも評価が保存される** — 「記録する」と同じ処理を呼ぶため、未入力なら初期値の星 4・集中度 4 が記録され、統計やスコアに混ざる | `mobile/src/features/rest/NapRatingScreen.tsx` | P2 |
| 5 | **オンボーディングの「連携する」でカレンダーが連携されない** — `calendarConnected: true` を保存するだけで Google の認証も同期も走らない。設定画面では連携済みと表示される | `mobile/src/features/onboarding/OnboardingScreen.tsx` | P2 |

### 次に着手すべき3項目（優先順・タスクフリーズ 12/21 に向けて）

1. **[P1] パスワード再設定メール** — メール送信サービス（Resend / Amazon SES など）を
   `password-reset.service.ts` に組み込み、トークンのログ出力を削除。`teamnap://` のリンクで開く。
   検証: 実在のメールアドレスに再設定メールが届き、アプリで再設定できる。サーバーログにトークンが出ない。
2. **[P1] 本番公開の最小セキュリティ** — `compose.yaml` の DB パスワードを `${POSTGRES_PASSWORD}` 化、
   `/auth/*` に `express-rate-limit`、`ensureUser` / `DEV_USER_ID` / `currentUserId()` を削除。
   検証: 連打で 429。`.env` の値で DB に接続できる。
3. **[P1] 審査でリジェクトされる要素を除去** — `(dev)/ai-test` を `__DEV__` ガード、サンプル予定の取り込みを
   本番で無効化、Google ログインを出さないなら UI から隠す（出すなら Sign in with Apple）。
   検証: production ビルドで該当画面・ボタン・ダミー予定が出ない。

---

# 1. Repository Structure

## Root

* [x] `README.md` が存在する
* [~] `LICENSE` が存在する（**0 バイト＝空**。P3）
* [x] `.gitignore` が存在する
* [x] `.env.example` が存在する（root は per-package へのポインタ、実体は `backend/` `mobile/`）
* [x] `compose.yaml` が存在する
* [x] `docs/` が存在する（`docs/README.md` が索引。`product/` `design/` `development/` `testing/` `deployment/` の 5 フォルダ・19 ファイル）
* [x] `mobile/` が存在する
* [x] `backend/` が存在する
* [x] `llm/` が存在する（`llm.md` + `prompts/`）

## 不要ファイル確認

* [x] `node_modules/` がGit管理されていない
* [x] `dist/` がGit管理されていない
* [x] `.env` がGit管理されていない（`*.env.example` のみ）
* [x] `.expo/` がGit管理されていない
* [x] `.gguf` Model fileがGit管理されていない
* [x] TypeScriptの生成済み `.js` が `src/` 内に残っていない
* [x] `.d.ts` / `.map` など不要なBuild Outputが `src/` に残っていない（`express.d.ts` は手書き宣言）
* [x] Repository root に不要な `package.json` / `package-lock.json` が無い

---

# 2. Git / GitHub

* [x] `main` branch が正常に存在する（統合先は `develop` → `main`）
* [x] 不要な大量変更がGit Statusに表示されていない
* [x] `.gitignore` がRootから各Projectに正しく適用されている（root + `backend/` + `mobile/`）
* [x] `package-lock.json` がMobile / BackendともにGit管理されている
* [x] `backend/prisma/migrations/` がGit管理されている（15 migrations + `migration_lock.toml`）
* [x] Issueベース／PR ベースで作業できる状態（本セッションで #41〜#49）
* [x] Feature branchを使用できる状態になっている
* [~] GitHub Actions は PR タイトル検査（`pr-title.yml`）のみ。**CI（backend `tsc`/`test`・mobile `tsc`）は無い**（P2）

確認:

```bash
git status
git branch -a
git ls-files | grep node_modules
```

期待結果:

```text
node_modules が表示されない
.env が表示されない
dist が表示されない
```

---

# 3. Mobile / Expo

## 基本構造

* [x] `mobile/package.json` が存在する
* [x] `mobile/package-lock.json` が存在する
* [x] `mobile/app.json` が存在する（`splash` は `expo-splash-screen` プラグイン config）
* [x] `mobile/tsconfig.json` が存在する（`expo/tsconfig.base` 継承、`@/*` パス）
* [x] `mobile/src/app/` が存在する
* [x] Expo Router が正常に導入されている（SDK 57 / expo-router `~57.0.18`）

## Dependency

* [x] `npm install` が成功する
* [x] `npx expo-doctor` → **21/21 pass**（PR #43 / #46 で 3 失敗を解消）
* [x] Expo package の version mismatch なし（SDK 57 のパッチ版に整合）
* [x] `npm audit`：backend **0 件** / mobile **3 件**（`decode-uri-component`→
  `query-string`→`expo-router`, 受容）。`overrides` + `.npmrc audit-level=high` で
  対応。方針は [dependency-security.md](./dependency-security.md)。`--force` は不可

確認:

```bash
cd mobile
npm install
npx expo-doctor
```

---

## Expo起動

* [x] `npx expo start` が成功する
* [x] Metro Bundlerが起動する（`:8081`）
* [x] iOS Simulatorで起動できる
* [~] 実機（Expo Go）：**要 Expo Go 最新化 + `mobile/.env` を LAN IP に**。手順は [device-testing.md](../testing/device-testing.md)
* [x] Expo Routerで画面遷移できる（タブ + `<TabSwipe>` 横スワイプ、PR #40）
* [x] `EXPO_PUBLIC_API_URL` を `constants/config.ts` が読む（実機は LAN IP／シミュレータは `localhost`）

確認:

```bash
cd mobile
npx expo start
```

---

# 4. Mobile Architecture

想定構成:

```text
mobile/src/
├── app/
├── components/
├── features/
├── services/
├── hooks/
├── types/
├── constants/
└── utils/
```

確認:

* [x] `app/` はScreen / Routingを担当（薄いラッパで `features/` を呼ぶ）
* [x] 画面本体は `features/<name>/<Name>Screen.tsx` に分離されている
* [x] API処理がScreen内に直接大量記述されていない
* [x] API処理は `services/` に分離されている（`api.ts` + `<feature>.ts` 16 本）
* [x] 再利用UIは `components/`（+ `components/ui/`）に分離されている
* [x] Shared Typeは `types/api.ts` に配置されている
* [x] Theme / Design Tokenは `theme/`（`colors.ts` / `spacing.ts`）に整理されている

---

# 5. Backend

## 基本構造

想定構成:

```text
backend/src/
├── app.ts
├── server.ts
├── routes/
├── controllers/
├── services/
├── middleware/
├── schemas/
├── realtime/
├── lib/
└── config/
```

確認:

* [x] `app.ts` がExpress Application構成を担当している
* [x] `server.ts` がServer起動を担当（HTTP + WebSocket を 1 プロセスで）
* [x] Route / Controller / Service が分離されている
* [x] DB処理がRouteに直接記述されていない
* [x] LLM呼び出しがControllerに直接記述されていない（`services/ai.service.ts` に集約）
* [x] `routes/index.ts` で `authenticate` を一括適用（`/health` `/auth` を除く。無認証は 401 を確認済み）

期待するFlow:

```text
Route → validate(zod) → Controller → Service → Prisma / Ollama
```

---

# 6. Backend TypeScript

* [x] `npm run build` が成功する
* [x] Build Outputは `dist/` のみ（`src/` は `.ts` のみ）
* [x] `src/` に `.js` が生成されない
* [x] `src/` に `.d.ts` が生成されない
* [x] NodeNext / ESM構成が統一（`type: module`、tsconfig `NodeNext`）
* [x] Relative importに `.js` extension（NodeNext が強制）
* [x] `npm run typecheck`（`tsc --noEmit`）が通る
* [x] `npm test`（`tsx --test`）が通る（**95 pass / 24 suites**、2026-12-01）。**`DATABASE_URL` が未設定だと env 検証で 9 ファイルが失敗する**（DB 接続は不要、値はダミーで可）

確認:

```bash
cd backend
npm run typecheck
npm test
npm run build
ls src dist
```

期待結果:

```text
src/  … .ts のみ
dist/ … app.js / server.js ほか
```

---

# 7. Backend Health Check

* [x] Backendが起動する（`npm run dev` / Docker `npm start`）
* [x] `GET /api/v1/health` Endpointが存在する
* [x] 正常なJSONを返す（`{"status":"ok","service":"team-nap-api","timestamp":...}` を確認）

確認:

```bash
cd backend
npm run dev
```

別Terminal:

```bash
curl http://localhost:3000/api/v1/health
```

期待例:

```json
{
  "status": "ok",
  "service": "team-nap-api",
  "timestamp": "2026-01-01T00:00:00.000Z"
}
```

---

# 8. PostgreSQL

* [x] PostgreSQL 17 Containerが `compose.yaml` に定義されている（healthcheck 付き）
* [x] Docker Volumeが設定されている（`postgres_data`）
* [x] Database User / Database NameがEnvironment Variable化（`POSTGRES_DB/USER/PASSWORD`）
* [x] Container再起動後もDataが保持される（ボリューム永続。本セッション中も維持）

確認:

```bash
docker compose up -d
docker compose ps
```

---

# 9. Prisma

## Version

* [x] `prisma` と `@prisma/client` のVersionが一致（ともに `^7.9.1`）
* [x] `@prisma/adapter-pg`（`^7.9.1`）導入済み

確認:

```bash
cd backend
npm list prisma @prisma/client @prisma/adapter-pg
```

---

## Prisma Config

* [x] `backend/prisma.config.ts` が存在する
* [x] `DATABASE_URL` が `prisma.config.ts` の `datasource.url` で渡されている
* [x] `schema.prisma` の `datasource` に `url = env(...)` を書いていない
* [x] `migrations.seed` が登録されている（`tsx prisma/seed.ts`）

---

## Prisma Validation

* [x] Schema Validationが成功する（`The schema ... is valid 🚀`）
* [x] Prisma Client生成が成功する（v7.9.1）

確認:

```bash
cd backend
npx prisma validate
npx prisma generate
```

---

# 10. Database Schema

現行Modelを確認する（`schema.prisma` で全項目確認済み）:

* [x] User（`email` unique / `name?` / `avatar?` / `passwordHash?`）
* [x] Session（bearer token の SHA-256 ハッシュ、`expiresAt` / `revokedAt`）
* [x] PasswordResetToken
* [x] Onboarding（初期設定 ＋ 設定画面の保存先: 睡眠 / 通知 / カレンダー連携状態 + `calendarLastSyncedAt`）
* [x] NapRecord（仮眠記録 ＋ `aiAdvice`）
* [x] CalendarEvent（per-user 予定。`source` = manual / google、`externalId`）
* [x] Team（`inviteCode` / `inviteCodeNormalized` unique）
* [x] TeamMembership（`activity` / `wakeAssistEnabled` / `role`）※ `wakeAssistEnabled` を変更する手段が無い（P1）
* [x] NapSession / Notification / PushToken
* [x] GoogleAccount（Google トークンを AES-256-GCM で暗号化保存）

次段階（未実装）:

* [ ] RestRecommendation（仮眠の提案の履歴・受諾フラグ。P3）

Relation確認（全て確認済み）:

* [x] User → NapRecord
* [x] User → CalendarEvent
* [x] User → Onboarding（1:1）
* [x] User → Session / PasswordResetToken
* [x] User → TeamMembership
* [x] Team → TeamMembership

制約（全て確認済み）:

* [x] User `email` が Unique
* [x] Onboarding が User ごとに1件（`userId` PK）
* [x] TeamMembership `(teamId, userId)` が Unique ＋ `(userId)` も Unique（1人1チーム）
* [x] CalendarEvent `(userId, externalId)` が Unique
* [x] 主要リレーションの FK に `onDelete: Cascade`

---

# 11. Prisma Migration

* [x] 初期〜最新の 15 Migration が `backend/prisma/migrations/` に存在する
* [x] MigrationがDatabaseへ適用できる（`migrate status` → `Database schema is up to date!`）
* [x] Migration folderがGit管理されている
* [x] `npm run db:seed` が再実行可能（upsert。本セッション中に複数回実行）

確認:

```bash
cd backend
npx prisma migrate status
npm run db:migrate
npm run db:seed
```

---

# 12. Docker

## Backend Image

* [x] `backend/Dockerfile` が存在する（`node:22-alpine`。`.dockerignore` あり）
* [x] `npm ci` が成功する（本セッションでイメージビルド確認）
* [x] `npx prisma generate` がDocker build中に成功する
* [x] `npm run build` がDocker build中に成功する
* [x] `dist/server.js` が存在する
* [x] 起動時に `prisma migrate deploy` が走る（Compose の `migrate` サービス。`backend` はその完了後に起動）

---

## Compose

* [x] Backend Serviceが定義されている
* [x] DB Serviceが定義されている
* [x] Backend → DBのNetwork接続が可能（`DATABASE_URL=...@db:5432`、`depends_on: db healthy`）
* [x] Backend Port `3000` がホスト公開されている（`3000:3000`）
* [!] DB Port `5432` がホスト公開されている（ローカル `npm run dev` には必要。本番は `deploy/compose.prod.yaml` が閉じる）
* [!] **DB パスワード `teamnap_dev` が `compose.yaml` に直書き**（`POSTGRES_PASSWORD` と `DATABASE_URL`。P1）
* [x] LLM（Ollama）Service は**定義済み**（`ollama` + `ollama-pull`。稼働確認済み）

確認:

```bash
docker compose up --build
```

---

# 13. Docker Runtime Verification

* [x] Backend ContainerがRunning（`team-nap-app-backend-1` Up）
* [x] DB ContainerがRunning（`team-nap-app-db-1` Up, healthy）
* [x] Ollama ContainerがRunning（`team-nap-app-ollama-1` Up, healthy）
* [x] Backend logsにCrashがない／`curl /api/v1/health` → 200

確認:

```bash
docker compose ps
docker compose logs backend
docker compose logs db
curl http://localhost:3000/api/v1/health
```

---

# 14. Mobile → Backend Connection

* [x] Mobile用API Serviceが存在する（`services/api.ts`。Bearer / `ApiError(0)` / 401 ハンドラ）
* [x] API Base URLを `EXPO_PUBLIC_API_URL` で指定（`constants/config.ts`）。REST も WS も同じ値で切替
* [x] Mobileから `/api/v1/health` 系（`/health/frontend-boot`）を呼ぶ
* [x] SimulatorからBackendへ接続できる（`localhost:3000`）
* [~] 実機：LAN IP 指定で可。ただし **IP は Wi‑Fi/テザリングで変わる**ため都度更新が要る（[device-testing.md](../testing/device-testing.md) §2‑3 / §7、Tailscale で固定可）

例:

```text
EXPO_PUBLIC_API_URL=http://<LOCAL_LAN_IP>:3000
```

---

# 15. AI / LLM

現状の実装を確認する（このリポジトリは **Ollama** ベース。llama.cpp 直叩きではない）。

* [x] `llm/` directoryが存在する（`llm.md` ＋ `prompts/{personal,team}.txt`）
* [x] `backend/src/services/ai.service.ts` が LLM 呼び出しを集約（`callGemma`）
* [x] `OLLAMA_URL` / `OLLAMA_MODEL` / `OLLAMA_TIMEOUT_MS` を env で定義（`config/env.ts`）
* [x] モデルタグ：既定 `gemma4:e2b`（日本語重視・~8GB/2CPU）。軽量は `gemma3:1b`
* [x] AIタイムアウト：`callGemma` は `OLLAMA_TIMEOUT_MS`（既定 60s、env 調整可）＋ `keep_alive:"30m"`
* [x] AI失敗時のフォールバック：home / nap / personal / team すべて（rule-based / 定型文）
* [x] **AI 生成の end-to-end 検証済み**（PR #47。`docker compose up` → `/ai/personal-comment` が生成文、Home headline が変わる、`POST /naps` の `aiAdvice` が Gemma 出力）
* [x] `.gguf` がGit管理されていない（`.gitignore` に `*.gguf`）
* [x] MobileからLLMへ直接接続していない（`services/api.ts` 経由で Backend のみ）

想定:

```text
Mobile → Backend → Ollama → Gemma
```

---

# 16. AI Recommendation Architecture

現状: 仮眠判定は **ルールエンジン**（`rest-decision.service.ts` / `decideRestTiming`）。
Gemma は判定文の言い換えのみ。以下を Remaining Task として棚卸しする。

* [x] `rest-recommendation.service.ts`（存在。実データ連携済み）
* [x] `ai.service.ts`（存在。Ollama 呼び出し）
* [x] Recommendation API（`POST /api/v1/rest/decision`）
* [x] Zod Validation（`schemas/ai.schema.ts` / rest は body なし）
* [x] Rule-based fallback（`decideRestTiming` 自体がルールベース）
* [x] AI Timeout / Error handling（`OLLAMA_TIMEOUT_MS` ＋ 全経路フォールバック）
* [x] チームレベルの提案（Home「みんなを誘う」→ `NapProposalSheet` → `/teams/nap-suggestion`。手動・空きスロット非連動）
* [ ] Recommendation persistence（未実装 = RestRecommendation テーブル。P3）
* [ ] `napCutoffHour`（設定値）を `decideRestTiming` に反映（P2・v1 の仮眠判定ロジック改善）
* [ ] 空きスロット連動の**自動**チーム提案（現状は手動のみ）

---

# 17. Documentation

`docs/` を確認する（2026-12 に目的別フォルダへ整理）。

* [x] `docs/README.md`（索引・読む順番・やりたいことから探す）
* [x] `docs/product/` — `requirements.md`（§8 に残タスク）/ `core-user-flow.md`
* [x] `docs/design/` — `architecture.md` / `backend.md` / `db.md` / `auth.md` / `team-feature.md` / `notifications.md` / `settings-architecture.md` / `google-integration.md` / `ai-development.md`
* [x] `docs/development/` — `setup.md` / `commit-conventions.md` / `dependency-security.md` / `implementation-checklist.md`（本ファイル）
* [x] `docs/testing/` — `testing-guide.md` / `device-testing.md` / `test-account.md`（シードは開発・デモ専用、ストア審査用アカウントの作り方）
* [x] `docs/deployment/` — `split-deployment.md`（本番公開チェックリスト §2 C-6）
* [x] ハッカソン審査向けの記述を本番向けに更新済み
* [x] `backend/` 直下に `.md` は無い（`docs/` に集約）

README確認:

* [x] Install手順（`backend/` と `mobile/` で別々に `npm install`）
* [x] Mobile起動方法
* [x] Backend起動方法
* [x] Docker起動方法
* [x] Prisma操作方法（`db:migrate` / `db:seed` / `db:reset`）
* [x] Environment Variables（PR #42 で per-package `.env.example` に整合。`OLLAMA_MODEL` も更新）
* [x] Git Workflow

---

# 18. Figma / UI Implementation

Designerとの連携状態を確認する。

* [~] Figma Design：各画面のコンポーネント comment に node 参照あり（例 `Figma "S02-01_Home", node 733:4460`）。共有状況そのものはコード外
* [x] Main Screen：ホーム / スケジュール / チーム / 統計 / 設定 の 5 タブ確定
* [x] Design Token：`theme/colors.ts`（TeamNap 変数）/ `theme/spacing.ts`（`spacing` / `radius`）
* [x] Color … `colors.ts` にトークン化
* [~] Typography … 専用トークン無し。各コンポーネントに fontSize/lineHeight/fontWeight を直書き（Figma 値をコメント）
* [x] Spacing / Border Radius … `spacing.ts`
* [x] Component State … `StatusChip` / `Toggle` / `PillButton` variant などで表現

Figma generated code をそのまま Architecture として使用せず、React Native
Component へ整理する（`mobile/src/components/` / `components/ui/`）。

---

# 19. Core MVP Remaining Tasks

以下を実装状況に応じて分類する。

> §19 は本セッションで API 疎通・コード確認済み。全て **[x]**。

## Authentication

* [x] User registration（`POST /auth/signup`）
* [x] Login（`POST /auth/login`）
* [x] Logout（`POST /auth/logout`）
* [ ] `logout-others` の画面（API のみ実装済み。P2）
* [x] Auth Middleware（`authenticate`、無認証 401 確認）
* [x] Mobile Auth state（`AuthContext` / expo-secure-store）
* [x] Password reset（`/auth/password-reset/{request,confirm}`）

## Schedule

* [x] Schedule List（`GET /schedule/day`）
* [x] Schedule Create（`POST /schedule/events`）
* [x] Schedule Edit（`PUT /schedule/events/:id`）
* [x] Schedule Delete（`DELETE /schedule/events/:id`）
* [x] Schedule API（per-user。他ユーザーの id は 404）
* [x] Schedule DB persistence（`CalendarEvent`。PR #38/#39）
* [x] Google カレンダー取り込み（`/settings/calendar/google/sync`。`GoogleAccount` 接続時は実 OAuth 増分同期、未接続はサンプル ← **本番では無効化**。P1）
* [x] Google サインイン（`POST /auth/google` / `/auth/google/link`。code+PKCE、id_token JWKS 検証、トークン AES-256-GCM 保存。要 Console 設定 → [google-integration.md](../design/google-integration.md)）
* [x] カレンダー実同期の周辺（`events.watch` webhook / 15 分 cron / 前景デバウンス同期）

## Sleep

* [x] Sleep Setting UI（設定 › 睡眠スケジュール）
* [x] Sleep Setting API（`/settings/sleep-schedule`）
* [x] Sleep Setting persistence（`Onboarding` の `bedtime` / `wakeTime` / `napCutoffHour`）

## Home

* [x] Today's schedule
* [x] Next free time（`getNextFreeSlot`。予定がある日のみ）
* [x] Rest recommendation（`/rest/decision`。ルールエンジン）
* [x] Loading / Empty / Error state
* [x] Solo（チーム未加入）レイアウト（`HomeNoTeamView`）

## Rest

* [x] 15-minute Timer（Start / Pause / Resume / Cancel）
* [x] Completion handling（評価 → ふりかえり）
* [x] Rest Session saving（`POST /naps` → `NapRecord` ＋ `aiAdvice`。Ollama or `buildAdvice`）

---

# 20. Team Features

* [x] Team作成（`POST /teams`）
* [x] Team参加（`POST /teams/join`）
* [x] Member一覧（`/home/member-status` / `/settings/team`）
* [x] メンバーのライブ在席（WebSocket `/api/v1/realtime`）
* [x] メンバー管理（owner のみ、`DELETE /teams/members/:id`）
* [x] 招待リンク共有（deep link）
* [x] Wake / Rest ナッジ（`/teams/members/:id/{wake,rest}`）
* [x] チーム仮眠提案（`/teams/nap-suggestion`。手動）
* [x] メンバーの選択アイコン表示（全ロースターに `avatar` を通す。PR #40）
* [x] Team平均 / サマリー（`NapRecord` 由来。`teamWeek()`。PR #50）
* [x] Rest ranking（実メンバーを週次仮眠スコア順。`getTeamRanking`。PR #50）
* [x] Team notification の永続化（`Notification` モデル + migration。PR #52）

---

# 21. Stats

* [x] Rest history（`/naps/history`）
* [x] Rest score（個人 = `NapRecord` 由来の実データ）
* [x] Weekly summary（今週 = 日曜〜土曜、`calendarWeek`）
* [x] 今週のコンディション折れ線（未来の日はプロットしない。PR #36）
* [ ] Recommendation acceptance（未実装 = RestRecommendation。P3）
* [x] チーム統計（`getTeamStats` = `teamWeek()` の per-member 集計。達成率 / 集中度 / 平均分 / 週次コンディション。PR #50）

---

# 22. Security / Configuration

* [x] `.env` がGit管理されていない（`.env.example` のみ commit）
* [~] Password / SecretがSource CodeにHardcodeされていない（seed の dev 資格情報のみ ＋ **`compose.yaml` の DB パスワード**。P1）
* [!] **シードアカウントのパスワードがリポジトリに公開**（`judge2026` など）— 本番 DB には絶対にシードしない（[test-account.md](../testing/test-account.md)）
* [!] **パスワード再設定トークンがサーバーログに出る**（メール未実装。P1）
* [x] Backend Input Validation（zod）が全 mutating route にある
* [x] エラーメッセージが日本語で統一されている（`HttpError` + zod）
* [x] DBへMobileから直接接続できない（必ず `/api/v1` 経由）
* [x] LLMへMobileから直接接続できない（`ai.service` 経由）
* [ ] **CORS が `cors()` 全開放**（allowlist 未設定。iOS アプリには影響しないため Web 版公開時に対応。P2）
* [ ] **`/auth/login` などに rate-limit なし**（P1）
* [ ] `helmet` なし（P2）
* [ ] `ensureUser` / `DEV_USER_ID` / `currentUserId()` の削除（現行経路では未到達。P1）
* [x] Production 時の HTTPS 対応を Document 化（`docs/development/setup.md`「本番デプロイ（VPS）」、`docs/deployment/split-deployment.md`、`deploy/` の Caddy 設定）

---

# 23. Final Verification Commands

以下を順番に実行する。

## Mobile

```bash
cd mobile
npm install
npx expo-doctor
npx tsc --noEmit
npx expo start
```

## Backend

```bash
cd backend
npm install
# backend/.env が無い場合: export DATABASE_URL=postgresql://teamnap:teamnap_dev@localhost:5432/teamnap
npx prisma validate
npx prisma generate
npm run typecheck
npm test
npm run build
```

## Docker

Repository root:

```bash
docker compose down
docker compose up --build
docker compose ps
```

## API

```bash
curl http://localhost:3000/api/v1/health
```

---

# 24. Claude Code 出力形式

確認完了後、以下の形式で結果を出力すること。

## A. 現在の実装状況

```text
Implemented:
Partially Implemented:
Not Implemented:
Broken:
```

## B. Critical Problems

Build / Runtime / Architecture上、優先して修正すべき問題を列挙する。

Priority:

```text
P0 = 起動不能 / Build不能
P1 = Core MVPをBlocking
P2 = MVPには必要だがBlockingではない
P3 = Later / Nice to have
```

## C. Remaining Tasks

以下の形式で整理する。

```text
[P0] Task name
Reason:
Files:
Verification:
```

## D. 推奨GitHub Issues

未完了Taskから、実装単位でIssue候補を生成する。

例:

```text
[Backend] パスワード再設定メールの送信（メール送信サービス導入・トークンのログ出力を削除）
[Backend/Sec] /auth/* に rate-limit + compose の DB パスワードを環境変数化
[Backend] ensureUser / DEV_USER_ID / currentUserId() を削除
[Backend] Google 未連携時のサンプル予定取り込みを本番で無効化
[Mobile] (dev)/ai-test を __DEV__ ガード
[Mobile] Google ログインを隠す or Sign in with Apple を追加
[Infra] APNs キー登録 + TestFlight でプッシュ配信を確認
[Infra] GitHub Actions CI（backend tsc/test + mobile tsc、DATABASE_URL を env に設定）
[Backend] チームの空きスロット交差 → 自動チーム仮眠提案（リリース後）
[Backend] RestRecommendation 永続化（リリース後）
```

> 済：在席の "offline" 導出、Google ログイン / カレンダー実同期、プッシュ通知（コード）、expo-doctor 3 失敗（#43/#46）、Ollama モデル実在タグ + 全経路フォールバック
> + end-to-end 検証（#44/#47）、既定モデル `gemma4:e2b`（#51）、チームサマリー /
> ランキング / 統計 / スコアを `NapRecord` 由来に（#50）、通知フィードを Postgres
> 永続化（#52）、`docs/architecture.md` / `docs/device-testing.md` / `docs/setup.md`（#42/#45）。

## E. 次に実施する3項目

現在のRepository状態から、次に行うべきTaskを優先順に3つだけ提示する。

各Taskについて:

```text
1. Task
Why:
Files to modify:
How to verify:
```

---

# 25. App Store リリース準備（iOS）

日程は冒頭の「リリース計画」。**12/20 までに実装、12/21 タスクフリーズ、12/31 に提出できる状態、2027 年 1 月に提出。**

## 外部手続き

* [ ] Apple Developer Program 登録（組織なら D-U-N-S 番号に 1〜2 週間かかることがある）
* [ ] App Store Connect の契約・税務・口座、Bundle ID `app.teamnap.mobile` でアプリ作成
* [ ] プライバシーポリシー URL・サポート URL（App Store の必須項目）
* [ ] Google ログインを v1 で出すか決定（出すなら Google の同意画面審査 ＋ Sign in with Apple）
* [ ] iPad 対応を決定（`app.json` の `supportsTablet: true` のままだと iPad も審査対象）

## 審査でリジェクトされる要素（P1）

* [ ] パスワード再設定メールが届く
* [ ] `(dev)/ai-test` が本番ビルドに入らない
* [ ] Google 未連携時にサンプル予定（ダミーデータ）が入らない
* [ ] Google ログインを出すなら Sign in with Apple がある
* [x] アカウント削除がアプリ内でできる（設定 › アカウント情報、`DELETE /auth/me`）
* [ ] 通知の許可を求める前に目的を説明する

## 本番インフラ

* [ ] VPS・ドメイン・ファイアウォール（22 / 80 / 443 のみ）
* [x] HTTPS / WebSocket（`deploy/Caddyfile` + `deploy/compose.prod.yaml`）
* [ ] 本番 `.env`（`NODE_ENV=production`・強い DB パスワード・メール送信の API キー）
* [ ] 本番 DB にシードを入れない
* [ ] バックアップ（毎日 `pg_dump`、VPS の外に保存）＋ 復元の確認
* [ ] 死活監視（`/api/v1/health`）・エラー追跡。**TestFlight テスト開始から審査完了まで止めない**

## ビルド（EAS → TestFlight）

* [x] EAS project id（`app.json` の `extra.eas.projectId`）
* [x] `eas.json` の `production` プロファイル（`distribution: store`、ビルド番号自動採番）
* [ ] EAS production 環境変数 `EXPO_PUBLIC_API_URL=https://<API ドメイン>/api/v1`
* [ ] APNs キー（`eas credentials`）
* [ ] アイコン（1024×1024・透過なし）・スプラッシュ・スクリーンショット
* [ ] `eas build --profile production --platform ios` → `eas submit --platform ios`

## TestFlight での確認（12/21〜、携帯回線から）

* [ ] 新規登録 → オンボーディング → ホーム
* [ ] 2 台の iPhone で別アカウント → 在席・ナッジがリアルタイムに反映
* [ ] 仮眠タイマー → 画面ロック中でも終了アラーム → 評価 → ふりかえり
* [ ] アプリを閉じた状態でプッシュ通知が届く
* [ ] パスワード再設定メール → アプリで再設定
* [ ] アカウント削除
* [ ] シードアカウント（`judge2026` / `samplepass123` / `teamnap-dev`）でログインできない
* [ ] `/api/v1/auth/debug` が使えない / 外部から 5432・11434 に接続できない

## 提出前（12/31 まで）

* [ ] 掲載情報・プライバシーラベル入力
* [ ] 審査用アカウント（本番で作成。シードは使わない）と審査メモ（1 アカウント = 1 端末、チーム機能の試し方）
* [ ] 最終ビルド（リリース候補）が TestFlight にあり、上のテストをすべて通過

---

# 完了条件

Architecture Reviewが完了したと判断する条件:

* [x] Mobileが起動する（Metro / tsc。実機は Expo Go 最新化 + LAN IP）
* [x] BackendがBuildできる（`npm run build` / Docker イメージ）
* [x] Docker Composeが起動する（`backend` / `db` / `ollama` 稼働確認）
* [x] PostgreSQLが起動する
* [x] Prisma Validationが通る
* [x] Prisma Clientが生成できる
* [x] `GET /api/v1/health` が正常Responseを返す
* [x] Gitに不要な生成物が含まれていない
* [x] Remaining TasksがPriority付きで整理されている（「直近の対応状況」＋「追加で洗い出したタスク」）
* [x] 次のGitHub Issues候補が明確になっている（§24 D）

App Store リリースの完了条件（12/31 時点で「提出できる状態」）:

* [ ] 残タスクの P1 がすべて完了（12/20）
* [ ] タスクフリーズ（12/21）後、TestFlight で §25 のテストをすべて通過
* [ ] 本番サーバーが稼働し、監視・バックアップが設定済み
* [ ] App Store Connect の掲載情報・プライバシー・審査用アカウントが入力済み
* [ ] 2027 年 1 月に審査へ提出
