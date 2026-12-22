# Sentry とは・Team Nap での使い方

## Sentry とは

アプリやサーバーで起きた **エラー・クラッシュ** と **遅い処理（パフォーマンス）** を自動で集めて、
Web の管理画面で一覧・通知してくれる **クラウドサービス**（<https://sentry.io>）。

- 「どのユーザーの端末で、どのバージョンで、どのコード行で落ちたか」が分かる
- 同じエラーは 1 件の **Issue** にまとめられ、件数・影響ユーザー数・初出バージョンが見られる
- 遅い画面・遅い API を **トレース** で内訳まで見られる
- 新しいエラーが出たらメール / Slack に通知できる

## 何をインストールする必要があるか

**Sentry 自体をサーバーにインストールする必要はない。** sentry.io（クラウド版）を使う。

| 場所 | やること | 状態 |
|---|---|---|
| sentry.io | アカウント・Organization・Project を作る（下の構成） | **未** |
| Backend（VPS） | SDK（`@sentry/node`）はコードに導入済み。サーバーの `.env` に `SENTRY_DSN` を書くだけ | SDK 済み / 設定 **未** |
| Mobile（EAS） | SDK（`@sentry/react-native`）はコードに導入済み。EAS の環境変数に DSN などを登録してビルドし直す | SDK 済み / 設定 **未** |

DSN（送信先の URL）を設定しない限り、どちらも何も送らない。

> 自分のサーバーに Sentry を立てる（self-hosted）こともできるが、メモリ 16GB 以上が必要で運用も重い。
> 今の規模ではクラウド版を使う。

## プロジェクトの構成（管理のしかた）

```text
Organization: teamnap            ← チーム全体。メンバー・請求・通知先をここで管理
├── Project: team-nap-backend    ← Platform: Node.js / Express
│     environment: production
└── Project: team-nap-mobile     ← Platform: React Native
      environment: production / preview（TestFlight・社内配布）
```

- **Project は backend と mobile で分ける。** DSN もそれぞれ別。エラーの種類・見る人・通知先が違うため
- **environment** で本番と検証（preview）を分ける。画面上部で切り替えて見る
- **release**（バージョン）ごとに「このリリースで増えたエラー」が分かる
  - Backend: デプロイ時に `SENTRY_RELEASE=<git SHA>` を渡す
  - Mobile: アプリのバージョン・ビルド番号が自動で付く
- **メンバー**: Organization に招待し、Project ごとに担当チームを割り当てる。
  無料プランは 1 ユーザーのみなので、複数人で見るなら有料プラン（Team）を検討（料金・上限は公式の料金ページで確認）

## 設定手順（まとめ）

1. sentry.io でアカウント作成 → Organization `teamnap` を作成
2. Project を 2 つ作成（Node.js / Express と React Native）→ それぞれの DSN をコピー
3. **Backend**: VPS のリポジトリ直下の `.env` に `SENTRY_DSN=…` を追加して再デプロイ
   → 詳細: [monitoring.md §6](./monitoring.md#6-エラー追跡トレースsentry)
4. **Mobile**: `eas env:set` で `EXPO_PUBLIC_SENTRY_DSN` などを登録し、
   ソースマップ用に Organization Auth Token を `SENTRY_AUTH_TOKEN`（secret）として登録 → EAS でビルドし直す
   → 詳細: [testing/performance-testing.md §2](../testing/performance-testing.md#2-sentry自動計測)
5. 各 Project の **Alerts** で「新しい Issue が出たら通知」を設定

## 日々の見方

| 見る場所 | 何を見るか |
|---|---|
| Issues | 新しいエラー。対応したら **Resolve**、対応しないものは **Ignore** |
| Releases | 新しいバージョンでエラー・クラッシュが増えていないか |
| Performance / Insights | 遅い API（backend）、起動時間・遅い画面（mobile） |
| Crash Free Sessions（mobile） | 目標 99.5% 以上 |

## 送らない情報

どちらも個人情報は送らない設定にしている（パスワード・リクエスト本文・Cookie・認証ヘッダー・
IP アドレス・URL のクエリ文字列）。プライバシーポリシーには「エラー情報の収集に外部サービス（Sentry）を利用」と記載する。
