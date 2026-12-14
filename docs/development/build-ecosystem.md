# フロントエンドのビルド構成と Backend との接続

Expo / Metro / Expo Go / EAS / Web ビルドがそれぞれ何をしていて、
アプリがどうやって Backend（ローカル or VPS）につながるのかをまとめる。

起動手順そのものは [setup.md](./setup.md)、実機での確認は
[device-testing.md](../testing/device-testing.md) を参照。

---

## 1. 全体像

```
                         GitHub（main）
              ┌──────────────┴──────────────┐
      backend/ ▼                      mobile/ ▼
  ┌────────────────────────┐   ┌──────────────────────────────────────────────┐
  │ VPS                    │   │ フロントエンド（Expo）                        │
  │  git pull              │   │                                              │
  │  docker compose up     │   │  開発中:  Metro（手元PC）──► Expo Go / dev client │
  │  Caddy ─► backend:3000 │   │  配布用:  EAS Build（Expo のクラウド）──► .apk/.ipa/.app │
  │  https://<API_DOMAIN>  │   │  Web:     npx expo start --web（開発確認のみ）    │
  └───────────▲────────────┘   └──────────────────────┬───────────────────────┘
              │                                       │
              └──── EXPO_PUBLIC_API_URL（REST + WebSocket）◄┘
```

- **Backend と Frontend のパイプラインは独立している。**
- 両者をつなぐのは **アプリに埋め込まれた `EXPO_PUBLIC_API_URL` だけ**。

---

> **本番デプロイの構成：** Backend は VPS、アプリは EAS Build → ストア配布のみ。
> Web 版のホスティング（Vercel 等）は**最終的なデプロイに含めない**。

## 2. 用語と役割

| 名前 | 何者か | どこで動くか | Team Nap での使い方 |
| --- | --- | --- | --- |
| **Expo（SDK）** | React Native の上に乗るフレームワーク＋ライブラリ群（`expo-router`, `expo-notifications` など）。現在 **SDK 57** | アプリ内（ライブラリ） | `mobile/` 全体。設定は `app.json` |
| **Expo CLI**（`npx expo ...`） | 開発サーバーの起動・Web 書き出しなどを行うコマンド | 手元 PC | `npx expo start`、`npx expo export -p web` |
| **Metro** | JavaScript のバンドラ兼開発サーバー。TS/JSX を 1 つの JS バンドルにまとめ、端末へ配信する。Expo CLI が内部で起動する | 手元 PC（`:8081`） | `npx expo start` で起動。保存すると端末に即反映（Fast Refresh） |
| **Expo Go** | ストアで配布されている「汎用の入れ物アプリ」。Metro から JS を受け取って実行する。ネイティブ部分は Expo Go 側に固定 | 端末・エミュレータ | 日常の開発と動作確認。カスタムネイティブモジュールが無いので全機能動く |
| **Development build（dev client）** | 自分のアプリ専用の Expo Go。ネイティブ部分を自前でビルドし、JS は Metro から受け取る | 端末・シミュレータ | `eas.json` の `development` プロファイル。Expo Go で足りない時だけ使う |
| **EAS Build** | Expo のクラウドでネイティブアプリ（`.apk` / `.aab` / `.ipa` / シミュレータ用 `.app`）をビルドするサービス | Expo のクラウド | `eas build --profile <名前>` |
| **EAS Submit** | ビルド済みアプリを App Store Connect / Google Play に提出 | Expo のクラウド | `eas submit`（`eas.json` の `submit.production`） |
| **EAS 環境変数** | EAS Build がビルド時に読む環境変数（`development` / `preview` / `production`） | Expo のクラウド | `eas env:set` / `eas env:list` |
| **Web 版** | `react-native-web` で同じコードをブラウザで動かしたもの | 手元 PC のブラウザ | `npx expo start --web` で開発中の一次確認にだけ使う。**本番デプロイには含めない**（Vercel 等での公開はしない） |

---

## 3. 2 つの動かし方：「Metro から読む」か「JS を同梱する」か

アプリが **JS をどこから得るか** で、必要なものが全く変わる。

### 3‑1. 開発モード（Metro が必要）

```
手元PC                                     端末 / エミュレータ
┌──────────────────────┐   JS バンドル    ┌──────────────────────────┐
│ npx expo start        │ ───────────────► │ Expo Go または dev client  │
│  └ Metro :8081        │   （LAN / USB）   │                          │
│ mobile/.env を読む    │                  └────────────┬─────────────┘
└──────────────────────┘                               │ API
                                                        ▼
                                     EXPO_PUBLIC_API_URL（.env の値）
```

- Expo Go と `development` プロファイルの dev client はこちら。
- **Metro を起動している PC が落ちるとアプリも動かない。**
- API の URL は **起動した人の `mobile/.env`** から読まれる。
  `.env` を変えたら `npx expo start -c` で再起動（アプリ内リロードでは読み直されない）。

### 3‑2. スタンドアロン（Metro 不要）

```
EAS（クラウド）                              端末 / エミュレータ / Appetize
┌──────────────────────────┐   .apk/.app     ┌──────────────────────────┐
│ eas build --profile preview│ ─────────────► │ Team Nap（JS 同梱済み）   │
│  EAS 環境変数を読む         │   ダウンロード  └────────────┬─────────────┘
│  JS をバンドルして同梱      │                              │ API
└──────────────────────────┘                              ▼
                                   EXPO_PUBLIC_API_URL（ビルド時に焼き込まれた値）
```

- `preview` / `preview:sim` / `production` プロファイルはこちら。
- **誰の PC も起動している必要はない。** ビルドが終われば完結する。
- API の URL は **EAS の環境変数（ビルド時点の値）** で固定される。
  手元の `mobile/.env` は**使われない**。URL を変えたら**ビルドし直し**。

---

## 4. Backend とのつながり

### 4‑1. `EXPO_PUBLIC_API_URL` の仕組み

- `mobile/src/constants/config.ts` が `process.env.EXPO_PUBLIC_API_URL` を読む。
- `EXPO_PUBLIC_` で始まる変数は、**バンドル時に文字列としてコードへ埋め込まれる**
  （実行時に環境から読むのではない）。だから「いつ・どこでバンドルしたか」で値が決まる。
- この 1 つで REST（`https://…/api/v1/...`）と WebSocket
  （`wss://…/api/v1/realtime`。`http` → `ws`、`https` → `wss` に自動変換）の両方が決まる。
- **未設定だと URL が空のままになり、すべての API 呼び出しが失敗する**
  （接続エラー画面）。`localhost` に自動で落ちたりはしない。
- 公開してよい値だけを入れること（バンドルに平文で入る）。秘密情報は Backend 側に置く。

### 4‑2. 状況別の URL

| 状況 | 値の置き場所 | `EXPO_PUBLIC_API_URL` |
| --- | --- | --- |
| iOS シミュレータ ＋ 手元 Backend | `mobile/.env` | `http://localhost:3000/api/v1` |
| Android エミュレータ ＋ 手元 Backend | `mobile/.env` | `http://10.0.2.2:3000/api/v1`（エミュレータから見た PC の localhost） |
| 実機（Expo Go）＋ 手元 Backend | `mobile/.env` | `http://<PC の LAN IP>:3000/api/v1`（同じ Wi‑Fi 必須） |
| Web（`npx expo start --web`）＋ 手元 Backend | `mobile/.env` | `http://localhost:3000/api/v1` |
| EAS `preview` / `preview:sim` ビルド | EAS 環境変数 `preview` | `https://<API_DOMAIN>/api/v1`（VPS） |
| EAS `production` ビルド（ストア版） | EAS 環境変数 `production` | `https://<API_DOMAIN>/api/v1`（VPS） |

> スタンドアロンビルドから `localhost` や LAN IP は使えない。ビルドを入れた端末から
> インターネット経由で到達できる **HTTPS の公開 URL** が必要（＝ VPS）。

### 4‑3. Backend 側のデプロイ（参考）

- Backend は GitHub → VPS（`git pull` → `docker compose -f compose.yaml -f deploy/compose.prod.yaml up -d --build`）。
  詳細は [deploy/README.md](../../deploy/README.md)。
- Caddy が `https://<API_DOMAIN>` で TLS を終端し `backend:3000` へ転送。WebSocket もそのまま通る。
- 疎通確認：`curl https://<API_DOMAIN>/api/v1/health` → `{"status":"ok",...}`
- **アプリのビルドと Backend のデプロイは連動しない。** API に破壊的変更を入れる場合は、
  先に Backend をデプロイ → その後アプリをビルド、の順にし、古いアプリが動き続けることも考慮する。

---

## 5. `eas.json` のプロファイル

| プロファイル | 何ができるか | JS | 配布 | 用途 |
| --- | --- | --- | --- | --- |
| `development` | dev client（Android は `.apk`） | Metro から | internal | Expo Go で足りない時の開発 |
| `preview` | Android `.apk` / iOS `.ipa`（登録済み端末のみ） | 同梱 | internal | チーム内の実機テスト |
| `preview:sim` | iOS **シミュレータ用** `.app`（`preview` を継承） | 同梱 | — | Mac シミュレータ / Appetize での機種確認。Apple 開発者アカウント不要 |
| `production` | Android `.aab` / iOS ストア用 | 同梱 | store | `eas submit` でストアへ |

- どのプロファイルの `environment` が、どの EAS 環境変数セットを読むかを決める
  （`preview:sim` は `preview` を継承するので `preview` の変数を読む）。
- バージョン番号は EAS 側で管理（`cli.appVersionSource: "remote"`、`autoIncrement`）。

---

## 6. EAS Build の起動方法と権限

| 起動方法 | ビルド対象 | 必要な権限 |
| --- | --- | --- |
| 手元から `eas build ...` | 手元の作業コピー（push 前でも可） | `nhashjps-team` の Developer 以上 ＋ `eas login` |
| EAS の GitHub 連携（expo.dev → プロジェクト → GitHub） | GitHub 上のコミット | GitHub への push / ラベル付け（連携は 1 回だけ設定） |
| GitHub Actions（`eas build --non-interactive --no-wait`） | GitHub 上のコミット | GitHub への push（`EXPO_TOKEN` を Secrets に登録） |

| 作業 | Expo org のメンバー権限 |
| --- | --- |
| `eas build` / `eas submit` を実行 | 必要 |
| EAS 環境変数の参照・変更（`eas env:list` / `eas env:set`） | 必要 |
| expo.dev でビルドログを見る | 必要 |
| ビルド成果物（`.apk` / `.app`）のインストール・実行 | 不要 |
| Expo Go ＋ 手元 Metro での開発 | 不要（Expo アカウント自体も不要） |

- iOS の実機用・ストア用ビルドには Apple Developer アカウントも必要。
  シミュレータ用（`preview:sim`）と Android ビルドには不要。
- `.app`（シミュレータ用）は実機の iPhone には入らない。
- Expo Go が実行するのは Metro が配信するコードのみで、EAS ビルドの成果物は実行しない。
