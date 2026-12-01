import { useState } from "react";
import {
  login,
  signInWithGoogle,
  AuthError,
  LoginResult,
} from "../services/authService";
import { useAuth } from "@/features/auth/AuthContext";
import { useI18n } from "@/i18n/I18nProvider";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type UseLoginResult = {
  email: string;
  password: string;
  isSubmitting: boolean;
  isGoogleSubmitting: boolean;
  errorMessage: string | null;
  setEmail: (value: string) => void;
  setPassword: (value: string) => void;
  submit: () => Promise<LoginResult | null>;
  submitWithGoogle: () => Promise<LoginResult | null>;
};

/**
 * ログイン画面の状態とバリデーション・送信処理をまとめたフック。
 * 画面コンポーネント側は表示に専念できるようにする。
 */
export function useLogin(): UseLoginResult {
  const { signIn } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const validate = (): string | null => {
    if (!email.trim()) return t.login.errors.emailRequired;
    if (!EMAIL_REGEX.test(email)) return t.login.errors.emailInvalid;
    if (!password) return t.login.errors.passwordRequired;
    return null;
  };

  const submit = async (): Promise<LoginResult | null> => {
    const validationError = validate();
    if (validationError) {
      setErrorMessage(validationError);
      return null;
    }

    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const result = await login({ email, password });
      await signIn(result);
      return result;
    } catch (error) {
      const message =
        error instanceof AuthError ? error.message : t.common.networkError;
      setErrorMessage(message);
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitWithGoogle = async (): Promise<LoginResult | null> => {
    setErrorMessage(null);
    setIsGoogleSubmitting(true);
    try {
      const result = await signInWithGoogle();
      await signIn(result);
      return result;
    } catch (error) {
      const message =
        error instanceof AuthError ? error.message : t.common.networkError;
      setErrorMessage(message);
      return null;
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  return {
    email,
    password,
    isSubmitting,
    isGoogleSubmitting,
    errorMessage,
    setEmail,
    setPassword,
    submit,
    submitWithGoogle,
  };
}
