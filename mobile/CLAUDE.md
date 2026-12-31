# mobile

Expo SDK 57 / React Native / expo-router。v1 は iOS だけに公開する。Web は開発時の確認用。

## 構成

- `src/app/` はルートだけの薄いラッパ。画面の本体は `src/features/<name>/`、データ取得は `src/hooks/`、API 呼び出しは `src/services/`。
- 色と余白は `src/theme/` のトークンを使う。新しい色コードを画面に直接書かない。
- API の型は `src/types/api.ts`。backend と手で同期する。
- DB や Ollama に直接つながない。必ず backend の API を通す。

## はまりやすい点

- **画面ロック中は JS のタイマーが止まる。** 経過時間を `setInterval` で数えない。終了時刻を保存し、表示のたびに `終了時刻 − 現在時刻` で計算する。
- アプリに戻ったときは `AppState` の `active` で状態を取り直す。タブの画面は開いたままなので、`useEffect` の初回読み込みだけでは古い表示が残る。
- 仮眠のアラームは端末のローカル通知（`src/services/push.ts`）。通知が許可されていないと鳴らない。
- プッシュ通知はシミュレータと Web では動かない。
- `.env` を変えたら `npx expo start -c` で起動し直す。
- 認証の画面遷移は `src/hooks/useProtectedRoute.ts` にまとめてある。画面ごとに書かない。

## 確認

`npx tsc --noEmit` を通す。タイマー、アラーム、通知を変えたら、iPhone で画面を手でロックして確かめる手順を PR に書く。
