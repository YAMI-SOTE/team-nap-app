import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { colors } from "@/theme/colors";
import { MoonStarsIcon } from "@/components/icons";
import type { RestReason } from "@/services/rest";

type Props = {
  start: string;
  end: string;
  minutes: number;
  reasons: RestReason[];
  onStart: () => void;
};

function reasonText(reason: RestReason): string | null {
  switch (reason.code) {
    case "AFTERNOON_DIP":
      return "昼過ぎは眠くなりやすい時間帯です";
    case "FREE_UNTIL":
      return `${reason.until} の予定まで空いています`;
    case "NO_NAP_TODAY":
      return "今日はまだ仮眠の記録がありません";
    case "LONG_SINCE_NAP":
      return "前の仮眠から2時間以上たっています";
    default:
      // 新しいサーバーが、このアプリの知らない理由を返しても落とさない。
      return null;
  }
}

/**
 * ホームの仮眠の提案カード。理由はふだん畳んでおき、知りたい人だけが開く。
 * サーバーが返した（＝本当に当てはまった）理由だけを並べる。
 */
export default function RestSuggestionCard({
  start,
  end,
  minutes,
  reasons,
  onStart,
}: Props) {
  const [open, setOpen] = useState(false);

  const lines = [
    ...reasons.map(reasonText).filter((line) => line !== null),
    `${minutes}分なら、深く眠り込む前に起きやすい長さです`,
  ];

  return (
    <View style={styles.card}>
      <View style={styles.text}>
        <Text style={styles.label}>そろそろ仮眠がおすすめです</Text>
        <Text style={styles.time}>
          {start}〜{end}
        </Text>
        <Text style={styles.detail}>{minutes}分だけ休んでみませんか？</Text>

        <Pressable
          onPress={() => setOpen((prev) => !prev)}
          hitSlop={{ top: 4, bottom: 4 }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={styles.toggle}
          testID="rest-suggestion-why"
        >
          <Text style={styles.toggleText}>なぜこの時間？</Text>
          <Ionicons
            name={open ? "chevron-up" : "chevron-down"}
            size={14}
            color={colors.white}
          />
        </Pressable>

        {open ? (
          <View style={styles.reasons}>
            {lines.map((line) => (
              <Text key={line} style={styles.detail}>
                ・{line}
              </Text>
            ))}
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={onStart}
        accessibilityRole="button"
        accessibilityLabel="仮眠を開始"
        style={styles.button}
      >
        <MoonStarsIcon size={20} color={colors.primary} />
        <Text style={styles.buttonText}>仮眠を開始</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    borderRadius: 18,
    backgroundColor: colors.primary,
    gap: 14,
  },
  text: {
    gap: 3,
  },
  label: {
    fontSize: 13,
    lineHeight: 20,
    fontWeight: "600",
    color: colors.white,
  },
  time: {
    fontSize: 26,
    lineHeight: 36,
    fontWeight: "700",
    color: colors.white,
  },
  detail: {
    fontSize: 12,
    lineHeight: 19,
    color: colors.white,
  },
  toggle: {
    alignSelf: "flex-start",
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  toggleText: {
    fontSize: 12,
    lineHeight: 19,
    fontWeight: "600",
    color: colors.white,
    textDecorationLine: "underline",
  },
  reasons: {
    gap: 2,
  },
  button: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.surface,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.primary,
  },
});
