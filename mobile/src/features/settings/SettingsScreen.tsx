import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

import { useNotificationSettings } from "@/hooks/useNotificationSettings";
import { useAuth } from "@/features/auth/AuthContext";
import { colors } from "@/theme/colors";
import AppBackground from "@/components/AppBackground";
import ConfirmDialog from "@/components/ConfirmDialog";
import Logo from "@/components/Logo";
import SettingsSection from "@/components/SettingsSection";
import SettingsRow from "@/components/SettingsRow";
import Toggle from "@/components/Toggle";
import NotificationBell from "@/components/NotificationBell";
import SegmentedControl from "@/components/SegmentedControl";
import { useI18n } from "@/i18n/I18nProvider";
import type { Locale } from "@/i18n";

// Each language is labelled in itself, so it is findable from either UI.
const LANGUAGE_OPTIONS: ReadonlyArray<{ key: Locale; label: string }> = [
  { key: "ja", label: "日本語" },
  { key: "en", label: "English" },
];

export default function SettingsScreen() {
  const router = useRouter();
  const { data, loading, error, setNotification } = useNotificationSettings();
  const { signOut } = useAuth();
  const { t, locale, setLocale } = useI18n();

  const [logoutOpen, setLogoutOpen] = useState(false);

  const confirmLogout = async () => {
    setLogoutOpen(false);
    await signOut();
    router.replace("/login");
  };

  return (
    <View style={styles.root}>
      <AppBackground />
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Logo width={68} color={colors.primary} />
            <NotificationBell />
          </View>

          <SettingsSection title={t.settings.sections.account}>
            <SettingsRow
              label={t.settings.accountInfo}
              onPress={() => router.push("/settings/account")}
            />
            <SettingsRow
              label={t.settings.sleepSchedule}
              onPress={() => router.push("/settings/sleep-schedule")}
            />
          </SettingsSection>

          <SettingsSection title={t.settings.sections.integrations}>
            <SettingsRow
              label={t.settings.calendar}
              onPress={() => router.push("/settings/calendar")}
            />
          </SettingsSection>

          <SettingsSection title={t.settings.sections.notifications}>
            <SettingsRow
              label={t.settings.napSuggestion}
              variant="control"
              trailing={
                <Toggle
                  value={data?.napSuggestion ?? false}
                  onValueChange={(value) => setNotification("napSuggestion", value)}
                />
              }
            />
            <SettingsRow
              label={t.settings.napEnd}
              variant="control"
              trailing={
                <Toggle
                  value={data?.napEnd ?? false}
                  onValueChange={(value) => setNotification("napEnd", value)}
                />
              }
            />
            <SettingsRow
              label={t.settings.teamNapSuggestion}
              variant="control"
              trailing={
                <Toggle
                  value={data?.teamNapSuggestion ?? false}
                  onValueChange={(value) =>
                    setNotification("teamNapSuggestion", value)
                  }
                />
              }
            />
            <SettingsRow
              label={t.settings.wakeSupport}
              variant="control"
              trailing={
                <Toggle
                  value={data?.wakeSupport ?? false}
                  onValueChange={(value) => setNotification("wakeSupport", value)}
                />
              }
            />
          </SettingsSection>

          <SettingsSection title={t.settings.sections.language}>
            <SegmentedControl
              options={LANGUAGE_OPTIONS}
              value={locale}
              onChange={setLocale}
            />
          </SettingsSection>

          <SettingsSection title={t.settings.sections.team}>
            <SettingsRow
              label={t.settings.teamSettings}
              onPress={() => router.push("/settings/team")}
            />
            <SettingsRow
              label={t.settings.logout}
              danger
              onPress={() => setLogoutOpen(true)}
            />
          </SettingsSection>

          <View style={styles.footer}>
            {loading ? <ActivityIndicator color={colors.primary} /> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        </ScrollView>
      </SafeAreaView>

      <ConfirmDialog
        visible={logoutOpen}
        title={t.settings.logoutDialog.title}
        message={t.settings.logoutDialog.message}
        confirmLabel={t.settings.logoutDialog.confirm}
        confirmAgainLabel={t.settings.logoutDialog.confirmAgain}
        doubleConfirm
        onConfirm={confirmLogout}
        onCancel={() => setLogoutOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    // Figma（node 733:5240）は上詰め＋セクション間 32px 固定。
    // justifyContent: "space-between" だと画面高に応じてセクション間が
    // 伸び縮みして、余白がデザインとズレる。
    gap: 32,
    // Figma は画面上端から 63px。SafeAreaView の上インセット（≒59）を
    // 差し引いた分だけをここで足す。
    paddingTop: 4,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 4,
  },
  footer: {
    minHeight: 20,
    justifyContent: "center",
  },
  errorText: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.error,
    textAlign: "center",
  },
});
