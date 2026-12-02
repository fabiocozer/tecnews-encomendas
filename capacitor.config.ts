import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.tecnews.encomendas',
  appName: 'Tecnews Pack',
  webDir: 'dist',
  server: {
    // Usar http evita bloqueio de mixed-content ao conectar em servidores locais (ex: http://192.168.1.x:3001)
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
