import { useEffect, useRef } from "react";
import { useRouter, useSegments } from "expo-router";

import { useAuth } from "@/features/auth/AuthContext";
import { napTimerStorage } from "@/services/napTimerStorage";

/**
 * 仮眠中にアプリが終了していたら、次に開いたときタイマー画面へ戻す。
 * 起動ごとに 1 回だけ、`useProtectedRoute` がホームへ移したあとに調べる。
 * 残り時間の復元は `RestScreen` が自分で行う。
 */
export function useResumeNap(): void {
  const { status, user } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const checkedRef = useRef(false);

  const root = (segments as readonly string[])[0] ?? "";
  const settled = root !== "" && root !== "splash" && root !== "(auth)";
  const userId = user?.onboardingCompleted ? user.id : undefined;

  useEffect(() => {
    if (checkedRef.current || status !== "signedIn" || !userId || !settled) return;
    checkedRef.current = true;
    if (root === "rest") return;

    void napTimerStorage.load(userId).then((timer) => {
      if (timer) router.push("/rest");
    });
  }, [status, userId, settled, root, router]);
}
