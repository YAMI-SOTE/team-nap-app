# TEAM-NAP-APP

> **仮眠から始める、チームの生産性向上アプリ。**

「ねむい…でも言い出しにくい」。Team Nap は、仲間同士で仮眠に誘い合うきっかけを
つくり、短時間の仮眠を習慣にすることで、集中力を高めながら
**「休むことを認め合えるチーム文化」** をつくるモバイルアプリです。

<p align="center">
  <img src="mobile/assets/adaptive-icon.png" alt="TEAM NAP" width="140" />
  <img src="mobile/assets/characters/cat-sleeping/4.webp" alt="昼寝中の猫" height="140" />
  <img src="mobile/assets/characters/cat-idle/4.webp" alt="通知を知らせる猫" height="140" />
  <img src="mobile/assets/characters/cat-team.webp" alt="チームの猫" height="140" />
</p>

## なぜ Team Nap か

### 課題: 休息の必要性と、休みにくさのギャップ

短い仮眠は集中力やパフォーマンスを高める。それでも多くの人が、**自分だけ休む
ことにためらいを感じている**。「自分は休みにくい」と感じる一方で、「周りには休んでほしい」と思っている。
**この認識のズレが、休憩・仮眠を妨げている。**

### ビジョン

日中の眠気や集中力の低下に対する答えは、**短い仮眠**。
足りないのは仮眠の効果ではなく、仕事中に「仮眠する」と言い出せるきっかけだ。

Team Nap は、仲間同士で仮眠に誘い合うきっかけをつくり、
**仮眠を個人の判断から、チームの文化へ** 変えていく。

### 使い方

| STEP | 内容 |
| --- | --- |
| 1. **あなたの今を AI がチェック** | 睡眠リズムや今日の予定、直近の仮眠から、休むべきタイミングと空き時間を提案。AI が今の仮眠状況にコメントする |
| 2. **仲間を仮眠に誘ってみる** | 「15 分みんなで仮眠しませんか？」とチームに提案。一人では休みにくい空気を、みんなで変える |
| 3. **短く、しっかりパワーナップ** | 15 分タイマーで仮眠。仮眠中はチームに「仮眠中」と表示され、起床はアラームでお知らせ |
| 4. **仮眠をみんなの習慣に変える** | 仮眠の記録やチームの仮眠状況（達成率・集中度の変化・ランキング）を共有し、休むことを認め合える職場をつくる |

### 提供価値

- 仲間同士で仮眠に誘い合うことで、**仕事中でも休みやすいきっかけ**をつくる
- 短時間の仮眠を習慣化し、**午後の集中力やパフォーマンス向上**を支える
- 休むことを個人の判断ではなく、**チームで認め合える文化**に変える

## システム構成

React Native / Expo（モバイル）、Node.js / Express + Prisma + PostgreSQL（API）、
Ollama 上の Gemma（AI コメント生成）で構成する。

<p align="center">
  <img src="docs/images/system-architecture.svg" alt="システム構成図: Mobile (Expo) → Backend (Express) → PostgreSQL / Ollama" width="720" />
</p>

<details>
<summary>テキスト版</summary>

```text
┌─────────────┐   REST /api/v1/*  (Bearer)   ┌──────────────────────────┐
│   Mobile    │  ─────────────────────────▶  │        Backend           │
│ Expo (RN)   │   WebSocket /api/v1/realtime │  Express 5 + TypeScript   │
└─────────────┘  ◀─────────────────────────  └───────────┬──────────────┘
                                                         │  Prisma 7 + adapter-pg
                                    ┌────────────────────┴────────────┐
                                    ▼                                 ▼
                            ┌────────────────┐               ┌──────────────────┐
                            │  PostgreSQL 17 │               │  Ollama (Gemma)  │
                            └────────────────┘               │  AI コメント生成  │
                                                             └──────────────────┘
```

</details>

Mobile は PostgreSQL / Ollama に直接アクセスせず、必ず Backend API を経由する。
全体像とレイヤリングは [docs/design/architecture.md](docs/design/architecture.md)。

## ディレクトリ構成

```text
team-nap-app/
├── mobile/        React Native / Expo アプリ
├── backend/       Express + Prisma API（この直下に package.json / tsconfig）
├── llm/           プロンプト資料（実行は Ollama）
├── docs/          設計・手順ドキュメント（入口: docs/README.md）
├── compose.yaml   Docker Compose（backend / db / ollama / ollama-pull）
└── README.md
```

## クイックスタート

```bash
# 1. Backend + DB + Ollama（Repository root で）
docker compose up --build

# 2. 別ターミナルで Mobile
cd mobile && npm install && npx expo start

# 3. 必要なら開発データ（テストアカウント + チーム）
docker compose run --rm migrate npm run db:seed
```

`mobile/.env`（`mobile/.env.example` をコピー）:

```env
EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1
```

実機で確認する場合や、Backend をローカル（`npm run dev`）で動かす場合の値・
手順は [docs/development/setup.md](docs/development/setup.md)。疎通確認は
`curl http://localhost:3000/api/v1/health`。

## ドキュメント

入口は **[docs/README.md](docs/README.md)**（索引・読む順番・やりたいことから探す）。
目的別に 5 つのフォルダに分かれています:

| フォルダ | 中身 | まず読むもの |
| --- | --- | --- |
| [docs/product/](docs/product/) | 何を作るか（要件・画面フロー・残タスク） | [requirements.md](docs/product/requirements.md) |
| [docs/design/](docs/design/) | どう作られているか（構成・API・DB・各機能） | [architecture.md](docs/design/architecture.md) |
| [docs/development/](docs/development/) | 開発の進め方（環境構築・コミットルール・依存管理） | [setup.md](docs/development/setup.md) |
| [docs/testing/](docs/testing/) | テストの仕方（手順・実機・テストアカウント） | [testing-guide.md](docs/testing/testing-guide.md) |
| [docs/deployment/](docs/deployment/) | 公開・本番運用（本番公開チェックリスト） | [split-deployment.md](docs/deployment/split-deployment.md) |

## 開発フロー

- 機能単位で `develop` から feature ブランチを切り、`develop` へ PR。
- Expo パッケージは `npx expo install <pkg>` で追加（SDK 版に整合させる）。
  不整合の確認は `npx expo-doctor`。
- `npm audit fix --force` は依存を破壊的に更新しうる（Prisma 7→6 / Expo 57→46）ため
  実行しない。監査対応の方針は [dependency-security.md](docs/development/dependency-security.md)。

## License

[LICENSE](./LICENSE) を参照。
