import { deviceStore } from "@/services/deviceStore";
import { parseNapTimer, type NapTimer } from "@/utils/napTimer";

/**
 * 途中の仮眠を端末に保存する。アプリが終了しても続きから戻れるようにするため。
 * 別のアカウントでログインしたときに他人の仮眠が出ないよう、本人の id も残す。
 *
 * 保存できなくてもタイマーとアラームは動くので、失敗は無視する。
 */
const NAP_TIMER_KEY = "teamnap.nap.timer";

// 「保存」と「削除」が続けて呼ばれても、呼んだ順に終わらせる。
let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): Promise<void> {
  queue = queue.then(task).catch(() => undefined);
  return queue;
}

export const napTimerStorage = {
  load: async (userId: string): Promise<NapTimer | null> => {
    await queue;
    try {
      const raw = await deviceStore.getItemAsync(NAP_TIMER_KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw) as { userId?: unknown; timer?: unknown } | null;
      return saved?.userId === userId ? parseNapTimer(saved.timer) : null;
    } catch {
      return null;
    }
  },
  save: (userId: string, timer: NapTimer): Promise<void> =>
    enqueue(() =>
      deviceStore.setItemAsync(NAP_TIMER_KEY, JSON.stringify({ userId, timer })),
    ),
  clear: (): Promise<void> =>
    enqueue(() => deviceStore.deleteItemAsync(NAP_TIMER_KEY)),
};
