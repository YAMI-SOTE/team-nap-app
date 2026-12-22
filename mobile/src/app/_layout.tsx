// Must be first: starts Sentry before anything else runs (no-op without a DSN).
import { Sentry, navigationIntegration } from "@/services/sentry";

import { useEffect } from "react";
import { Platform } from "react-native";
import { Stack, useNavigationContainerRef } from "expo-router";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";

import { notifyFrontendBoot } from "@/services/appBoot";
import { AuthProvider, useAuth } from "@/features/auth/AuthContext";
import { NotificationsProvider } from "@/features/notifications/NotificationsProvider";
import { RealtimeProvider } from "@/features/realtime/RealtimeProvider";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useForegroundCalendarSync } from "@/hooks/useForegroundCalendarSync";
import WebFrame from "@/components/WebFrame";
import BootOverlay from "@/components/BootOverlay";
// Side-effect: injects global CSS on web (focus-ring reset, color-scheme).
import "@/styles/webGlobalStyles";

function RootNavigator() {
  const { status } = useAuth();

  // Redirect on every navigation according to the session (also catches a
  // directly-typed URL on web).
  useProtectedRoute();
  // Keep Google Calendar events fresh on foreground (throttled, silent).
  useForegroundCalendarSync();

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        {/*
          Inside the tab area the iOS edge-swipe must not pop the root
          Stack back to the auth screens underneath — horizontal swipes
          here switch tabs instead (see components/TabSwipe).
        */}
        <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
      </Stack>
      {status === "loading" ? <BootOverlay /> : null}
    </>
  );
}

function RootLayout() {
  // One Sentry transaction per screen (with time-to-initial-display).
  const navigationRef = useNavigationContainerRef();
  useEffect(() => {
    navigationIntegration.registerNavigationContainer(navigationRef);
  }, [navigationRef]);

  useEffect(() => {
    async function sendBootSignal() {
      try {
        const result = await notifyFrontendBoot({
          platform: Platform.OS,
          bootedAt: new Date().toISOString(),
        });
        console.log(`[frontend] ${result.message}`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown boot error";
        console.log(`[frontend] boot notification failed: ${message}`);
      }
    }
    sendBootSignal();
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AuthProvider>
        <RealtimeProvider>
          <NotificationsProvider>
            {/* Centres the phone-width column in a desktop browser; no-op on native. */}
            <WebFrame>
              <RootNavigator />
            </WebFrame>
          </NotificationsProvider>
        </RealtimeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

// Reports render errors and measures the app-start span up to first render.
export default Sentry.wrap(RootLayout);
