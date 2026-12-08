import type { CapacitorConfig } from '@capacitor/cli'

// Naqbu's iPhone and iPad client: the same game files as the Android app (dist-native/, built at
// the root with `pnpm build:appstore`) in a WKWebView. It mirrors shells/android/capacitor.config.ts;
// keep the two in step.
// The id is permanent once a build has shipped: iOS keeps a hero's saves under it, and the App
// Store record is tied to it. It is the Android and desktop id too: one id on every platform.
const config: CapacitorConfig = {
  appId: 'com.naqbu.app',
  appName: 'Naqbu',
  webDir: '../../dist-native',
  loggingBehavior: 'production',
  backgroundColor: '#000000',
  ios: {
    backgroundColor: '#000000',
    // The page fills the screen and keeps its controls clear of the notch and the home bar itself
    // (viewport-fit=cover and env(safe-area-inset-*) in the game's own styles).
    contentInset: 'never',
    // The terminal is a fixed grid drawn to fit the window: no rubber-band scrolling, and no link
    // previews under a long press, which the game uses for its own holds.
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  // The game is black in every theme, so the status bar carries light text always.
  plugins: { SystemBars: { style: 'DARK' } },
}

export default config
