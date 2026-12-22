// Expo's default Metro config + Sentry debug IDs, so stack traces from
// release builds can be matched to their uploaded source maps.
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

module.exports = getSentryExpoConfig(__dirname);
