import type { CapacitorConfig } from '@capacitor/cli'

// Naqbu's Android client: the game's own files (dist-native/, built at the root) in a WebView.
// The id is permanent once a build has shipped: Android keeps a hero's saves under it, and an
// update must carry the same id and the same signing key.
const config: CapacitorConfig = {
  appId: 'com.naqbu.app',
  appName: 'Naqbu',
  webDir: '../../dist-native',
  loggingBehavior: 'production',
  backgroundColor: '#000000',
  android: { backgroundColor: '#000000' },
  // The game is black in every theme, so the status and navigation bars carry light icons always.
  plugins: { SystemBars: { style: 'DARK' } },
}

export default config
