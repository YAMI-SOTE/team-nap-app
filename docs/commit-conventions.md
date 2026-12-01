# コミットメッセージと PR タイトルのルール

## ルールは 1 つだけ

コミットメッセージ・PR タイトルの先頭に **種類** を付ける。

```
<種類>: <要約>
```

| 種類 | 使うとき | 例 |
|---|---|---|
| `feat` | 新機能・画面の追加や変更 | `feat: チーム画面に在席表示を追加` |
| `fix` | バグ修正 | `fix: タイマーが止まらない問題を修正` |
| `perf` | パフォーマンス改善 | `perf: 背景画像を WebP に変換` |
| `refactor` | 動作を変えないコード整理 | `refactor: API 呼び出しを共通化` |
| `docs` | ドキュメントのみ | `docs: セットアップ手順を更新` |
| `build` | ビルド・依存関係（EAS、`app.json`、`package.json`、Dockerfile） | `build: Expo を 57.0.20 に更新` |
| `ci` | CI/CD（GitHub Actions、`deploy/` のデプロイ設定・スクリプト） | `ci: PR ごとに型チェックを実行` |
| `revert` | 以前のコミットの取り消し | `revert: 在席表示の追加を取り消し` |
| `chore` | 上のどれにも当てはまらないもの（`.gitignore`、PR テンプレートなどの GitHub 設定） | `chore: .gitignore を整理` |

**迷いやすいもの**

| 変更内容 | 種類 |
|---|---|
| `.github/workflows/` の変更、デプロイ手順・サーバー設定（`deploy/`、`compose.yaml`） | `ci` |
| ライブラリの追加・更新、EAS のビルド設定 | `build` |
| `.github/` のテンプレートや Issue 設定など、ワークフロー以外の GitHub 設定 | `chore` |
| 見た目（UI）の変更 | 新しく作る・変える → `feat`、崩れを直す → `fix` |
| テストの追加・修正 | 対象の変更と同じ種類（機能のテスト → `feat`、バグのテスト → `fix`）。テストだけなら `chore` |

- `:` の後ろに半角スペース。要約は日本語で OK
- 範囲を書きたいときは任意で `fix(onboarding): ...` のように書ける

---

## 1. GitHub 側（設定不要・自動）

PR を作ると **「PR title」** チェックが自動で走る。

- タイトルが `タイマー修正` → ❌ 失敗（理由が表示される）
- タイトルを `fix: タイマー修正` に編集 → ✅ 成功（再プッシュ不要）

main へは **Squash and merge** でマージする。PR タイトルがそのまま main のコミットメッセージになるので、
ブランチ内の途中のコミットメッセージは多少雑でも問題ない。

---

## 2. ローカル側（各自 1 回だけ・任意だが推奨）

コミット時にエディタへ種類の一覧（テンプレート）が表示されるようにする。

### 設定

リポジトリのフォルダで 1 回だけ実行:

```bash
git config commit.template .gitmessage
```

- このリポジトリだけに適用される（他のリポジトリには影響しない）
- 新しく clone し直した場合は、もう一度実行する

### 確認

```bash
git config commit.template
# → .gitmessage と表示されれば OK
```

### 使い方

```bash
git add .
git commit          # ← -m を付けない
```

エディタが開き、種類の一覧が表示される。1 行目に `fix: ...` のように書いて保存・終了する。
（`#` で始まる行は自動で消える）

> **テンプレートが表示されない場合**
> - `git commit -m "..."`、VS Code のコミット欄、GitHub Desktop ではテンプレートは表示されない。
>   その場合も、上の表の種類を先頭に付けて書けば OK
> - エディタを VS Code にしたい場合: `git config --global core.editor "code --wait"`

### 設定を戻す

```bash
git config --unset commit.template
```

---

## 3. 管理者のみ（GitHub の設定・1 回だけ）

1. **Settings → General → Pull Requests**
   - 「Allow squash merging」だけを有効にし、「Default commit message」を **Pull request title** にする
   - 「Allow merge commits」「Allow rebase merging」を無効にする
2. **Settings → Branches（または Rules → Rulesets）→ main**
   - 「Require status checks to pass」を有効にし、`check`（PR title）を必須にする
