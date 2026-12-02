import { Capacitor, registerPlugin } from '@capacitor/core';

interface NativeScannerPlugin {
  scan(): Promise<{ value: string; cancelled?: boolean }>;
}

const NativeScanner = registerPlugin<NativeScannerPlugin>('NativeScanner');

export async function tryNativeAndroidScan(): Promise<{
  handled: boolean;
  value?: string;
  cancelled?: boolean;
  error?: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { handled: false };
  }

  try {
    const res = await NativeScanner.scan();
    if (res?.cancelled) {
      return { handled: true, cancelled: true };
    }
    if (res?.value) {
      return { handled: true, value: res.value.trim() };
    }
    return { handled: true, cancelled: true };
  } catch (err) {
    return {
      handled: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
