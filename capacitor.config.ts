import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.birdlivestock.app',
  appName: 'Bird Livestock',
  webDir: 'dist',
  android: {
    // Everything ships inside the APK; no remote content is loaded.
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // Edge-to-edge with correct env(safe-area-inset-*) values (Capacitor 8 core plugin).
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#2d6a3e',
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#2d6a3e',
    },
  },
}

export default config
