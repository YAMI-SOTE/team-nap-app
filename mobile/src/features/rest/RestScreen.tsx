import { useState, useEffect, useRef } from "react";
import {
  Alert,
  AppState,
  LayoutChangeEvent,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import { colors } from "@/theme/colors";
import SpriteLoop from "@/components/SpriteLoop";
import {
  CAT_SLEEPING_FRAMES,
  CAT_SLEEPING_FRAME_MS,
} from "@/constants/characters";
import { useAuth } from "@/features/auth/AuthContext";
import { toClockTime } from "@/utils/date";
import {
  napWindow,
  pauseNapTimer,
  remainingMs,
  remainingSeconds,
  resumeNapTimer,
  startNapTimer,
  type NapTimer,
  type RunningNapTimer,
} from "@/utils/napTimer";
import { setMyStatus } from "@/services/team";
import { napTimerStorage } from "@/services/napTimerStorage";
import {
  cancelNapEndAlarm,
  ensureNapAlarmPermission,
  scheduleNapEndAlarm,
} from "@/services/push";
import { startNapSession, endNapSession } from "@/services/rest";

// 15分（900秒）
const INITIAL_TIME = 15 * 60;
// 表示の更新間隔。残り時間は毎回計算し直すので、精度には関係しない。
const TICK_MS = 250;
// 予定時刻からこの時間内に気づけたら「開いたまま 0:00 になった」とみなす。
const LIVE_FINISH_MS = 2000;
const STROKE_WIDTH = 12;

// Figma（S02-02_Nap_Timer, node 138:695）実測値。
// 402px幅のフレーム基準で、カード312px／リング280px（内側16pxパディング）。
const FIGMA_FRAME_WIDTH = 402;
const FIGMA_CARD_SIZE = 312;
const FIGMA_RING_INSET = 16;

// フレーム背景 #fafafa / カード背景 #f7fafa（--tn-bg-canvas）。
const SCREEN_BG = "#FAFAFA";
const CARD_BG = "#F7FAFA";

export default function RestScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  // null = まだ始めていない。残り時間の元になるのは常にこの値。
  const [timer, setTimer] = useState<NapTimer | null>(null);
  const [timeLeft, setTimeLeft] = useState(INITIAL_TIME);
  // 保存済みの仮眠を読み終えるまでは、新しい仮眠を始めさせない。
  const [restored, setRestored] = useState(false);
  const startingRef = useRef(false);
  const finishedRef = useRef(false);
  const mountedRef = useRef(true);

  // While the nap screen is open, show up as 仮眠中 to teammates; flip
  // back to 作業中 on leave. Best-effort (no-ops when not in a team).
  useEffect(() => {
    mountedRef.current = true;
    setMyStatus("resting");
    return () => {
      mountedRef.current = false;
      setMyStatus("online");
      // Clear the live "あと◯分" card no matter how the screen is left
      // (finished, cancelled, back, auto-complete → rating).
      endNapSession();
      // Leaving the screen means this nap is over one way or another, so
      // the pending alarm and the saved timer must not outlive it.
      void cancelNapEndAlarm();
      void napTimerStorage.clear();
    };
  }, []);

  const applyTimer = (next: NapTimer) => {
    setTimer(next);
    setTimeLeft(remainingSeconds(next, Date.now()));
    if (userId) void napTimerStorage.save(userId, next);
  };

  // Publish / refresh the live nap session whenever the countdown starts
  // or resumes, so teammates' "あと◯分" tracks the real wake time.
  //
  // The alarm is scheduled here too, and this is the part that actually
  // wakes the user: the countdown below only runs while the app is
  // foregrounded, and a napping phone is locked. Pausing cancels it so a
  // paused nap does not ring at the old time.
  const runTimer = (next: RunningNapTimer) => {
    applyTimer(next);
    const leftMs = remainingMs(next, Date.now());
    if (leftMs <= 0) return;
    startNapSession(Math.ceil(leftMs / 60_000));
    void scheduleNapEndAlarm(leftMs / 1000);
  };

  // アプリが終了していた場合は、保存した仮眠の続きから始める。
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void napTimerStorage.load(userId).then((saved) => {
      if (cancelled) return;
      if (saved?.status === "running") runTimer(saved);
      else if (saved) applyTimer(saved);
      setRestored(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // The nap is recorded on the rating screen (with the wake / focus
  // rating), which then opens the ふりかえり screen with the AI advice.
  const goToRating = (finished: NapTimer | null) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const now = Date.now();
    // 始める前の「終了」は 0 分（評価画面側で記録しない）。
    const { minutes, date, start, end } = napWindow(
      finished ?? startNapTimer(INITIAL_TIME * 1000, now),
      now,
    );
    router.replace({
      pathname: "/naps/rating",
      params: { minutes: String(minutes), date, start, end },
    });
  };

  // Redraw the countdown. The interval stops while the phone is locked, so
  // recompute right away when the app comes back.
  useEffect(() => {
    if (timer?.status !== "running") return;

    const tick = () => {
      const now = Date.now();
      const left = remainingSeconds(timer, now);
      setTimeLeft(left);
      if (left > 0) return;

      clearInterval(interval);
      // 開いたまま 0:00 になったときだけ評価へ進む。ロック中に過ぎていたら
      // 0:00 で止めて、本人が「終了」を押すのを待つ。
      const finishedLive =
        now - timer.endsAt < LIVE_FINISH_MS &&
        AppState.currentState !== "background";
      if (finishedLive) goToRating(timer);
    };

    const interval = setInterval(tick, TICK_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") tick();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [timer]);

  // 実際に描画された画面幅を onLayout で測定する。
  // Dimensions.get('window') はWeb環境で実際の表示幅とズレることがあるため、
  // 見た目のコンテナ幅と必ず一致するこちらを正として使う。
  const [screenWidth, setScreenWidth] = useState(0);

  const handleLayout = (e: LayoutChangeEvent) => {
    const measuredWidth = e.nativeEvent.layout.width;
    if (measuredWidth > 0 && measuredWidth !== screenWidth) {
      setScreenWidth(measuredWidth);
    }
  };

  // Figmaのフレーム幅(402px)に対する比率で、実画面幅にスケーリングする。
  // カードは画面幅の 78% 前後（312 / 402）に収まるよう上限も設ける。
  const scale = screenWidth > 0 ? Math.min(screenWidth / FIGMA_FRAME_WIDTH, 1) : 0;
  const CARD_SIZE = FIGMA_CARD_SIZE * scale;
  const TIMER_SIZE = CARD_SIZE - FIGMA_RING_INSET * 2 * scale;
  const RADIUS = Math.max((TIMER_SIZE - STROKE_WIDTH) / 2, 0);
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  };

  const isActive = timer?.status === "running";
  const isFinished = isActive && timeLeft === 0;

  // Clock time the timer will reach 0 → shown in the speech bubble.
  const wakeAt = toClockTime(
    new Date(isActive ? timer.endsAt : Date.now() + timeLeft * 1000),
  );

  const progress = timeLeft / INITIAL_TIME;
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  const startNew = () => {
    if (!mountedRef.current) return;
    runTimer(startNapTimer(INITIAL_TIME * 1000, Date.now()));
  };

  const handleStart = async () => {
    if (!restored || startingRef.current) return;
    startingRef.current = true;
    const canRing = await ensureNapAlarmPermission();
    startingRef.current = false;
    if (!mountedRef.current) return;
    if (canRing) {
      startNew();
      return;
    }
    Alert.alert(
      "アラームが鳴りません",
      "通知が許可されていないため、仮眠が終わってもお知らせできません。設定で通知を許可してください。",
      [
        { text: "設定を開く", onPress: () => void Linking.openSettings() },
        { text: "このまま始める", onPress: startNew },
      ],
    );
  };

  const handleStartPause = () => {
    if (!timer) {
      void handleStart();
    } else if (timer.status === "running") {
      applyTimer(pauseNapTimer(timer, Date.now()));
      void cancelNapEndAlarm();
    } else {
      runTimer(resumeNapTimer(timer, Date.now()));
    }
  };

  const handleReset = () => {
    setTimer(null);
    setTimeLeft(INITIAL_TIME);
    void cancelNapEndAlarm();
    void napTimerStorage.clear();
    // Stay on screen but no longer napping → drop the teammate card now.
    endNapSession();
  };

  const handleEnd = () => goToRating(timer);

  const playPauseLabel = isActive ? "一時停止" : timer ? "再開" : "開始";

  return (
    <View style={styles.container} onLayout={handleLayout}>
      <StatusBar style="dark" />

      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        {/* NavigationBar */}
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="戻る"
          >
            <Ionicons
              name="chevron-back"
              size={24}
              color={colors.textPrimary}
            />
          </Pressable>
          <Text style={styles.mainTitle}>仮眠中</Text>
          <View style={styles.headerSpacer} />
        </View>

        {CARD_SIZE > 0 ? (
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
          >
            {/* Illustration — 眠る猫 ＋ 起床時刻の吹き出し（しっぽ付き） */}
            <View style={styles.illustration}>
              {/* Figma の猫は 5 コマループのインスタンス（node 813:1763） */}
              <SpriteLoop
                frames={CAT_SLEEPING_FRAMES}
                size={168}
                frameDurationMs={CAT_SLEEPING_FRAME_MS}
              />
              <View style={styles.bubble}>
                <Text style={styles.bubbleText}>
                  {isFinished
                    ? "時間になったよ\n「終了」を押してね"
                    : `ゆっくり休んでね\n${wakeAt} に起こすよ`}
                </Text>
                <View style={styles.bubbleTail} />
              </View>
            </View>

            {/* タイマー円（背景に浮かぶ独立した白い丸カード） */}
            <View
              style={[
                styles.timerCard,
                { width: CARD_SIZE, height: CARD_SIZE, borderRadius: CARD_SIZE / 2 },
              ]}
            >
              <Svg
                width={TIMER_SIZE}
                height={TIMER_SIZE}
                style={[styles.svgContainer, styles.svgRotated]}
              >
                <Circle
                  cx={TIMER_SIZE / 2}
                  cy={TIMER_SIZE / 2}
                  r={RADIUS}
                  stroke={colors.borderSubtle}
                  strokeWidth={STROKE_WIDTH}
                  fill="none"
                />
                <Circle
                  cx={TIMER_SIZE / 2}
                  cy={TIMER_SIZE / 2}
                  r={RADIUS}
                  stroke={colors.borderBrand}
                  strokeWidth={STROKE_WIDTH}
                  fill="none"
                  strokeDasharray={CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                />
              </Svg>

              <View style={styles.timeTextContainer}>
                <Text style={styles.labelRemaining}>残り</Text>
                <Text style={styles.timeText}>{formatTime(timeLeft)}</Text>
              </View>
            </View>

            {/* 操作ボタン（それぞれ独立した丸ボタン。カードには入っていない） */}
            <View style={styles.buttonSection}>
              <Pressable style={styles.buttonContainer} onPress={handleEnd} testID="timer-end-button">
                <View style={styles.iconButton}>
                  <MaterialCommunityIcons name="stop" size={28} color={colors.textPrimary} />
                </View>
                <Text style={styles.buttonLabel}>終了</Text>
              </Pressable>

              <Pressable
                style={styles.buttonContainer}
                onPress={handleStartPause}
                disabled={isFinished}
                testID="timer-play-pause-button"
              >
                <View
                  style={[
                    styles.iconButton,
                    styles.playPauseButton,
                    isFinished && styles.buttonDisabled,
                  ]}
                >
                  <Ionicons
                    name={isActive ? "pause" : "play"}
                    size={32}
                    color={colors.white}
                    style={isActive ? {} : { marginLeft: 3 }}
                  />
                </View>
                <Text style={styles.buttonLabel}>{playPauseLabel}</Text>
              </Pressable>

              <Pressable style={styles.buttonContainer} onPress={handleReset} testID="timer-reset-button">
                <View style={styles.iconButton}>
                  <Ionicons name="refresh-outline" size={28} color={colors.textPrimary} />
                </View>
                <Text style={styles.buttonLabel}>最初から</Text>
              </Pressable>
            </View>
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  safeArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  headerSpacer: {
    width: 24,
  },
  mainTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  body: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  illustration: {
    width: "100%",
    height: 168,
    marginTop: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  bubble: {
    position: "absolute",
    top: 0,
    right: 0,
    maxWidth: 150,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#C4EAE9",
    paddingHorizontal: 14,
    paddingVertical: 9,
    transform: [{ rotate: "-2deg" }],
    shadowColor: "#12292C",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  bubbleTail: {
    position: "absolute",
    left: 22,
    bottom: -6,
    width: 12,
    height: 12,
    backgroundColor: colors.white,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#C4EAE9",
    transform: [{ rotate: "45deg" }],
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 21,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  timerCard: {
    marginTop: 10,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: CARD_BG,
    shadowColor: "#12292C",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 6,
  },
  svgContainer: {
    position: "absolute",
  },
  svgRotated: {
    transform: [{ rotate: "-90deg" }],
  },
  timeTextContainer: {
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  labelRemaining: {
    fontSize: 20,
    fontWeight: "300",
    color: colors.textTertiary,
  },
  timeText: {
    fontSize: 64,
    fontWeight: "400",
    color: colors.textTertiary,
    fontVariant: ["tabular-nums"],
  },
  buttonSection: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-end",
    gap: 32,
    marginTop: 20,
  },
  buttonContainer: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  iconButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.white,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#12292C",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 4,
  },
  playPauseButton: {
    backgroundColor: colors.borderBrand,
    borderColor: colors.borderBrand,
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  buttonLabel: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: "400",
  },
});
