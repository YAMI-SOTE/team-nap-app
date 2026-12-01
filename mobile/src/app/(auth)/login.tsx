import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";

import { colors } from "@/theme/colors";
import { useLogin } from "@/hooks/useLogin";
import { useI18n } from "@/i18n/I18nProvider";
import EntryBackground from "@/components/EntryBackground";
import KeyboardDismiss from "@/components/KeyboardDismiss";
import LabeledInput from "@/components/LabeledInput";
import OrDivider from "@/components/OrDivider";
import PillButton from "@/components/PillButton";
import { GoogleIcon } from "@/components/icons";
import Logo from "@/components/Logo";

/**
 * ログイン画面（Figma "S01-02_Login", node 733:4277）。
 *
 * Content は px24 / pt63 / pb24 の中央寄せスタックで、要素間は 16px。
 * ロゴ → 見出し → フォーム（12px 間隔）→ ログイン → または → Google →
 * 新規登録リンク、の順に並ぶ。
 */
export default function LoginScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const {
    email,
    password,
    isSubmitting,
    isGoogleSubmitting,
    errorMessage,
    setEmail,
    setPassword,
    submit,
    submitWithGoogle,
  } = useLogin();

  const isBusy = isSubmitting || isGoogleSubmitting;

  const handleSubmit = async () => {
    const result = await submit();
    if (result) {
      router.replace("/home");
    }
  };

  const handleGoogleSubmit = async () => {
    const result = await submitWithGoogle();
    if (result) {
      router.replace("/home");
    }
  };

  return (
    <EntryBackground>
      <StatusBar style="dark" />
      <KeyboardDismiss>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Logo width={68} color={colors.primary} />

            <View style={styles.heading}>
              <Text style={styles.title}>{t.login.title}</Text>
              <Text style={styles.subtitle}>{t.login.subtitle}</Text>
            </View>

            <View style={styles.form}>
              <LabeledInput
                label={t.login.emailLabel}
                placeholder="example@gmail.com"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!isBusy}
                testID="login-email-input"
              />

              <LabeledInput
                label={t.login.passwordLabel}
                placeholder={t.login.passwordPlaceholder}
                value={password}
                onChangeText={setPassword}
                revealToggle
                editable={!isBusy}
                testID="login-password-input"
              />

              <TouchableOpacity
                style={styles.forgotLink}
                onPress={() => router.push("/forgot-password")}
                disabled={isBusy}
                accessibilityRole="link"
              >
                <Text style={styles.forgotLinkText}>
                  {t.login.forgotPassword}
                </Text>
              </TouchableOpacity>
            </View>

            <PillButton
              label={t.login.submit}
              onPress={handleSubmit}
              loading={isSubmitting}
              disabled={isBusy}
              elevated={false}
              style={styles.primaryButton}
              testID="login-submit-button"
            />

            <OrDivider />

            <PillButton
              variant="outline"
              label={t.login.google}
              onPress={handleGoogleSubmit}
              loading={isGoogleSubmitting}
              disabled={isBusy}
              icon={
                <GoogleIcon size={20} />
              }
              style={styles.googleButton}
              textStyle={styles.googleButtonText}
              testID="login-google-button"
            />

            {errorMessage ? (
              <Text style={styles.errorText} testID="login-error-text">
                {errorMessage}
              </Text>
            ) : null}

            <View style={styles.signUpRow}>
              <Text style={styles.signUpText}>{t.login.noAccount}</Text>
              <TouchableOpacity
                onPress={() => router.replace("/signup")}
                disabled={isBusy}
              >
                <Text style={styles.signUpLink}>{t.login.signUp}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
      </KeyboardDismiss>
    </EntryBackground>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 63,
    paddingBottom: 24,
  },
  heading: {
    width: "100%",
    gap: 4,
  },
  title: {
    // Figma: Heading/H1 — 28px / 1.4 / 700
    fontSize: 28,
    lineHeight: 39,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  subtitle: {
    // Figma: Body/S-Regular — 13px / 1.6
    fontSize: 13,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  form: {
    width: "100%",
    gap: 12,
  },
  forgotLink: {
    alignSelf: "flex-end",
  },
  forgotLinkText: {
    // Figma: Caption/Bold — 12px / 1.6 / 700
    fontSize: 12,
    lineHeight: 19,
    fontWeight: "700",
    color: colors.textBrand,
  },
  primaryButton: {
    minHeight: 47,
  },
  googleButton: {
    minHeight: 47,
    borderColor: colors.borderDefault,
    paddingHorizontal: 12,
  },
  googleButtonText: {
    fontSize: 14,
    color: colors.textPrimary,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 19,
    color: colors.error,
    textAlign: "center",
  },
  signUpRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
  },
  signUpText: {
    fontSize: 12,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  signUpLink: {
    fontSize: 12,
    lineHeight: 19,
    fontWeight: "700",
    color: colors.textBrand,
  },
});
