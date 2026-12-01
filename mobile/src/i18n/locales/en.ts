import type { Dictionary } from "../types";

const plural = (count: number, one: string, other: string) =>
  count === 1 ? one : other;

const en: Dictionary = {
  common: {
    loading: "Loading…",
    genericError: "Something went wrong",
    networkError: "A network error occurred",
    cannotReachServer: "Can't reach the server",
    requestFailed: (p) => `Request failed (${p.status})`,
  },
  tabs: {
    home: "Home",
    schedule: "Schedule",
    team: "Team",
    stats: "Stats",
    settings: "Settings",
  },
  login: {
    title: "Welcome back",
    subtitle: "Sign in with your email address",
    emailLabel: "Email",
    passwordLabel: "Password",
    passwordPlaceholder: "Enter your password",
    forgotPassword: "Forgot your password?",
    submit: "Sign in",
    google: "Sign in with Google",
    noAccount: "Don't have an account?",
    signUp: "Sign up",
    errors: {
      emailRequired: "Please enter your email address",
      emailInvalid: "That email address doesn't look right",
      passwordRequired: "Please enter your password",
    },
  },
  settings: {
    sections: {
      account: "Account",
      integrations: "Integrations",
      notifications: "Notifications",
      team: "Team",
      language: "Language",
    },
    accountInfo: "Account details",
    sleepSchedule: "Sleep schedule",
    calendar: "Calendar",
    napSuggestion: "Nap suggestions",
    napEnd: "Nap finished",
    teamNapSuggestion: "Nap invites from your team",
    wakeSupport: "Wake-up help from members",
    teamSettings: "Team settings",
    logout: "Log out",
    logoutDialog: {
      title: "Log out?",
      message:
        "This ends the session on this device. You'll need to sign in again.",
      confirm: "Log out",
      confirmAgain: "Yes, log out",
    },
  },
  home: {
    headlineLoading: ["Today the team is", "loading…"],
    teamState: "Team status",
    adviceLoading: "Loading AI advice…",
    resting: (p) =>
      `${p.count} ${plural(p.count, "member", "members")} resting`,
    freeAround: (p) => `Free around ${p.time}`,
    restRecommended: "Time for a rest",
    restFor: (p) => `How about a ${p.minutes}-minute break?`,
    startNap: "Start nap",
    nap: "Nap",
    invite: "Invite the team",
    joinTeam: "Join a team",
    freeSlotNote: (p) =>
      `${p.start}–${p.end} · ${p.count} ${plural(p.count, "member", "members")} free`,
    proposalSent: (p) => `Suggested a ${p.minutes}-minute nap`,
  },
};

export default en;
