import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.brofahroe.ftthphotoqc',
  appName: 'FTTH Photo QC',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
