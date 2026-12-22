# モバイルアプリのパフォーマンス計測

アプリ（iOS）の起動時間・描画・クラッシュを測る手順。サーバー側は
[deployment/monitoring.md](../deployment/monitoring.md)。

| 何を見るか | 道具 | いつ | 節 |
|---|---|---|---|
| クラッシュ・エラー、起動時間、画面ごとの表示時間、カクつき | Sentry（`@sentry/react-native`） | 常時（自動） | §2 |
| FPS（UI / JS スレッド） | Perf Monitor | 開発中 | §3.1 |
| 不要な再レンダー | React DevTools の Profiler | 開発中 | §3.2 |
| CPU の重い処理・メモリ・起動 | Xcode Instruments | リリース前 | §3.3 |
| 実ユーザーの起動時間・ハング・メモリ・電池 | Xcode Organizer / App Store Connect | リリース後 | §4 |

---

## 1. 原則

- **数値として記録するのは release ビルド（TestFlight / ストア版）だけ。**
  開発ビルド（`__DEV__`）は JS が遅く、桁違いの数値になる。開発ビルドで見るのは「どこが重いか」の比較だけ。
- 測るたびに **端末・OS・回線・ビルド番号** を一緒に記録する（§5 の表）。
- 基準端末は手元で一番遅い iPhone（SE 級）。速い端末だけで測らない。

目標（案）:

| 指標 | 目標 |
|---|---|
| コールドスタート → ホーム表示（ログイン済み） | iPhone SE 級で 3 秒以内 |
| 画面遷移・スクロール | 60fps 近く（Sentry の Frozen frames がほぼ 0） |
| ホーム画面のデータ表示（4G 相当） | 1.5 秒以内 |
| クラッシュなしセッション率 | 99.5% 以上 |

## 2. Sentry（自動計測）

`mobile/src/services/sentry.ts` で初期化。**DSN を設定した release ビルドでだけ** 送信する
（開発ビルド・Web・DSN 未設定では何もしない）。

自動で取れるもの:

- **クラッシュ・JS エラー**（ネイティブクラッシュ含む）とクラッシュなしセッション率
- **App Start**: コールド / ウォームスタートの時間
- **画面ごとのトランザクション**: expo-router の画面遷移ごとに 1 件。Time to Initial Display（TTID）付き
- **Slow / Frozen frames**（16ms / 700ms 超えのフレーム）と JS スレッドの停止（stall）

個人情報は送らない（`sendDefaultPii: false`、セッションリプレイなし、HTTP の URL からクエリ文字列を削除）。

### 設定（1 回だけ）

1. Sentry で React Native のプロジェクトを作り、DSN をコピー（バックエンドとは別プロジェクト推奨）
2. EAS の環境ごとに設定:

   ```bash
   cd mobile
   eas env:set --environment production --name EXPO_PUBLIC_SENTRY_DSN --value https://xxxx@oXXXX.ingest.sentry.io/XXXX
   eas env:set --environment production --name EXPO_PUBLIC_SENTRY_ENVIRONMENT --value production
   eas env:set --environment preview    --name EXPO_PUBLIC_SENTRY_DSN --value https://xxxx@oXXXX.ingest.sentry.io/XXXX
   eas env:set --environment preview    --name EXPO_PUBLIC_SENTRY_ENVIRONMENT --value preview
   # 任意: トレースする割合（0〜1、デフォルト 0.2）。テスター数が少ない間は 1 でよい
   eas env:set --environment preview    --name EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE --value 1
   ```

3. スタックトレースを元のソースで読めるように、ソースマップのアップロード用に **secret** を設定:

   ```bash
   eas env:set --environment production --visibility secret --name SENTRY_AUTH_TOKEN --value <Sentry の Organization Auth Token>
   eas env:set --environment production --name SENTRY_ORG     --value <org slug>
   eas env:set --environment production --name SENTRY_PROJECT --value <project slug>
   ```

   未設定でもビルドは通る（`eas.json` で `SENTRY_ALLOW_FAILURE=true`。development は
   `SENTRY_DISABLE_AUTO_UPLOAD=true`）。ただしその場合スタックトレースが読めないので、本番前に必ず設定する。

### 動作確認と見る場所

- preview ビルドを入れて数画面操作 → Sentry の **Performance → Mobile** に App Start と画面のトランザクションが出れば OK
- 見る指標: **App Start（cold）の p75**、画面ごとの **TTID**、**Slow / Frozen frames**、**Crash Free Sessions**
- 目標を超えた画面だけを §3 の道具で調べる

## 3. 手動計測（原因を探す）

Sentry で「どの画面が遅いか」が分かったら、ここで「なぜ遅いか」を調べる。

### 3.1 Perf Monitor（FPS）

開発ビルド（dev client）で、端末を振る → 開発メニュー → **Perf Monitor**。
UI / JS スレッドの FPS が表示される。スクロール・アニメーション・画面遷移で 60 から大きく落ちる場所を探す。

本番に近い JS で見たいときは、最適化を有効にして起動する:

```bash
cd mobile
npx expo start --no-dev --minify
```

### 3.2 React DevTools の Profiler（再レンダー）

1. `npx expo start` → ターミナルで `j` を押して DevTools を開く
2. **Profiler** タブ → 記録開始 → 遅い操作をする → 停止
3. 1 回の操作で何度も描画されているコンポーネント、描画時間が長いものを探す
   （設定の「Highlight updates when components render」をオンにすると画面上でも分かる）

開発モードなので時間の絶対値は当てにしない。**回数と相対的な重さ** を見る。

### 3.3 Xcode Instruments（CPU・メモリ・起動）

Mac と実機（USB 接続）が必要。release 構成でネイティブビルドする:

```bash
cd mobile
npx expo run:ios --configuration Release --device
```

（`ios/` は生成物で git 管理外。`npx expo prebuild` で作り直せる）

Xcode で `mobile/ios/*.xcworkspace` を開き **Product → Profile**（⌘I）→ テンプレートを選ぶ:

| テンプレート | 見るもの |
|---|---|
| App Launch | コールドスタートの内訳（どこで時間を使っているか） |
| Time Profiler | CPU を使っている関数（重いスレッドを展開する） |
| Allocations / Leaks | メモリの増え方。画面を行き来して増え続けないか |
| Animation Hitches | カクつき（ヒッチ）の発生箇所 |

## 4. リリース後に見るもの（習慣）

**リリース後 1 週間は毎日、その後は月 1 回**、次を確認して §5 の表に記録する。

- **Sentry**: Crash Free Sessions、新しいエラー、App Start と遅い画面
- **Xcode Organizer**（Xcode → Window → Organizer → 対象アプリ）
  - **Metrics**: 起動時間（Launch Time）、ハング率（Hang Rate）、メモリ、電池（Battery Usage）、ディスク書き込み
  - **Crashes**: ユーザーの同意済み端末から集まったクラッシュ
  - 数値はバージョンごとに比べられる。前のバージョンより悪化していないかを見る
- **App Store Connect** → アプリ → **分析**（クラッシュ数・セッション数）、**TestFlight** のテスターからのクラッシュ・フィードバック

Organizer の Metrics は利用者がある程度いないと表示されない（数日〜かかる）。それまでは Sentry を見る。

## 5. 記録の書き方

測ったら次の形で残す（PR や Issue に貼る）。

| 日付 | ビルド | 端末 / OS | 回線 | コールドスタート | ホーム表示 | 気になった画面 / FPS | メモ |
|---|---|---|---|---|---|---|---|
| 2026-12-22 | 1.0.0 (12) | iPhone SE 3 / iOS 26 | Wi-Fi | 2.4s | 1.1s | チーム画面 45fps | 初回計測 |
