/**
 * Japanese strings — the **source of truth** for the dictionary shape.
 *
 * Every other locale is typed as `Dictionary` (derived from this object),
 * so a key added here and missing from `en.ts` is a compile error.
 * Strings that take values are functions, which gives each language its
 * own word order and plural rules with type-checked parameters.
 *
 * Sample scope: tabs, login, settings, home and the API client. The rest
 * of the app still has inline Japanese — move it here screen by screen.
 */
const ja = {
  common: {
    loading: "読み込み中",
    genericError: "エラーが発生しました",
    networkError: "通信エラーが発生しました",
    cannotReachServer: "サーバーに接続できません",
    requestFailed: (p: { status: number }) => `通信に失敗しました（${p.status}）`,
  },
  tabs: {
    home: "ホーム",
    schedule: "スケジュール",
    team: "チーム",
    stats: "統計",
    settings: "設定",
  },
  login: {
    title: "おかえりなさい",
    subtitle: "メールアドレスでログインしてください",
    emailLabel: "メールアドレス",
    passwordLabel: "パスワード",
    passwordPlaceholder: "パスワードを入力",
    forgotPassword: "パスワードをお忘れですか？",
    submit: "ログイン",
    google: "Googleでログイン",
    noAccount: "アカウントをお持ちでない方は",
    signUp: "新規登録",
    errors: {
      emailRequired: "メールアドレスを入力してください",
      emailInvalid: "メールアドレスの形式が正しくありません",
      passwordRequired: "パスワードを入力してください",
    },
  },
  settings: {
    sections: {
      account: "アカウント",
      integrations: "連携",
      notifications: "通知",
      team: "チーム",
      language: "言語",
    },
    accountInfo: "アカウント情報",
    sleepSchedule: "睡眠スケジュール",
    calendar: "カレンダー連携",
    napSuggestion: "仮眠の提案",
    napEnd: "仮眠の終了",
    teamNapSuggestion: "チームからの仮眠提案",
    wakeSupport: "メンバーからの起床サポート",
    teamSettings: "チーム設定",
    logout: "ログアウト",
    logoutDialog: {
      title: "ログアウトしますか？",
      message:
        "このデバイスのセッションを終了します。もう一度ログインが必要になります。",
      confirm: "ログアウト",
      confirmAgain: "本当にログアウトする",
    },
  },
  home: {
    headlineLoading: ["今日のチームは", "確認中です"] as [string, string],
    teamState: "チームの状態",
    adviceLoading: "AIアドバイスを読み込み中",
    resting: (p: { count: number }) => `${p.count}人がひとやすみ中`,
    freeAround: (p: { time: string }) => `${p.time}ごろ休めそう`,
    restRecommended: "そろそろ休息がおすすめです",
    restFor: (p: { minutes: number }) => `${p.minutes}分だけ休んでみませんか？`,
    startNap: "仮眠を開始",
    nap: "仮眠する",
    invite: "みんなを誘う",
    joinTeam: "チームに参加する",
    freeSlotNote: (p: { start: string; end: string; count: number }) =>
      `${p.start}〜${p.end} ・ ${p.count}人が予定なし`,
    proposalSent: (p: { minutes: number }) => `${p.minutes}分の仮眠を提案しました`,
  },
};

export default ja;
