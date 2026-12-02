import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  ImagePlus,
  RefreshCw,
  ScanLine,
  X,
} from 'lucide-react';
import { isNativeApp } from '../lib/api';
import { tryNativeAndroidScan } from '../lib/nativeScanner';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.PDF_417,
];

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const scannerId = `barcode-reader-${useId().replace(/:/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [useWebFallback, setUseWebFallback] = useState(false);
  const [nativeAttempt, setNativeAttempt] = useState(0);
  const [nativeLaunching, setNativeLaunching] = useState(false);
  const [nativeNote, setNativeNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');

  // 1) On Android APK, try Google ML Kit Native Scanner first!
  useEffect(() => {
    if (!open) {
      setUseWebFallback(false);
      setNativeNote(null);
      setError(null);
      return;
    }

    if (!isNativeApp()) {
      setUseWebFallback(true);
      return;
    }

    let active = true;
    setNativeLaunching(true);
    setNativeNote(null);

    void tryNativeAndroidScan().then((res) => {
      if (!active) return;
      setNativeLaunching(false);
      if (res.handled) {
        if (res.value) {
          onDetected(res.value);
        }
        onClose();
      } else {
        setNativeNote(
          res.error
            ? `Scanner nativo Google indisponível agora (${res.error}). Abrindo câmera do app...`
            : 'Abrindo câmera do aplicativo...',
        );
        setUseWebFallback(true);
      }
    });

    return () => {
      active = false;
    };
  }, [open, nativeAttempt, onClose, onDetected]);

  // 2) WebView / Browser camera scanner (upgraded for QR + shipping barcodes)
  useEffect(() => {
    if (!open || !useWebFallback) return;

    let cancelled = false;
    setError(null);
    setStarting(true);

    const stopCurrent = async () => {
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s) {
        try {
          if (s.isScanning) await s.stop();
          await s.clear();
        } catch {
          // ignore cleanup error
        }
      }
    };

    const startScanner = async () => {
      try {
        let cameraConfig: string | MediaTrackConstraints = {
          facingMode: 'environment',
        };

        try {
          const list = await Html5Qrcode.getCameras();
          if (!cancelled && list.length > 0) {
            setCameras(list);
            if (selectedCameraId && list.some((c) => c.id === selectedCameraId)) {
              cameraConfig = selectedCameraId;
            } else {
              // Pick main rear camera when multiple lenses exist
              const rear =
                list.find((c) => /back|rear|traseira|environment/i.test(c.label)) ||
                list[list.length - 1];
              cameraConfig = rear.id;
              setSelectedCameraId(rear.id);
            }
          }
        } catch {
          // fallback to facingMode constraint
        }

        if (cancelled) return;

        const scanner = new Html5Qrcode(scannerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true,
          },
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          cameraConfig,
          {
            fps: 15,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
              const size = Math.max(
                180,
                Math.min(Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.78), 320),
              );
              return { width: size, height: size };
            },
            videoConstraints: {
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          (decodedText) => {
            if (cancelled) return;
            cancelled = true;
            onDetected(decodedText.trim());
            void stopCurrent();
            onClose();
          },
          () => {
            // ignore frame miss
          },
        );
        if (!cancelled) setStarting(false);
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          setError(
            err instanceof Error
              ? `Não foi possível acessar a câmera: ${err.message}. Tente "Ler de uma Foto" abaixo ou verifique a permissão da câmera nas configurações do Android.`
              : 'Erro ao iniciar a câmera.',
          );
        }
      }
    };

    const timer = setTimeout(() => void startScanner(), 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      void stopCurrent();
    };
  }, [open, useWebFallback, selectedCameraId, onClose, onDetected, scannerId]);

  const handleScanPhoto = async (file?: File | null) => {
    if (!file) return;
    setError(null);
    try {
      const s =
        scannerRef.current ||
        new Html5Qrcode(scannerId, {
          formatsToSupport: SUPPORTED_FORMATS,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
          verbose: false,
        });
      if (s.isScanning) {
        await s.stop();
      }
      const decoded = await s.scanFile(file, false);
      if (decoded?.trim()) {
        onDetected(decoded.trim());
        onClose();
      }
    } catch {
      setError(
        'Não foi possível identificar um QR Code ou código de barras nesta foto. Tente aproximar mais com boa iluminação.',
      );
    }
  };

  if (!open) return null;

  // Brief translucent overlay while native Google scanner opens
  if (nativeLaunching && !useWebFallback) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
        <div className="rounded-2xl border border-slate-700 bg-slate-900 px-6 py-5 text-center shadow-2xl">
          <ScanLine className="mx-auto h-8 w-8 animate-pulse text-emerald-400" />
          <p className="mt-2 text-sm font-semibold text-white">Abrindo leitor Google...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-emerald-400">
            <Camera className="h-5 w-5" />
            <h3 className="font-semibold text-white">Leitor de QR Code / Barras</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          {nativeNote && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-2.5 text-xs text-sky-200">
              {nativeNote}
            </div>
          )}

          {cameras.length > 1 && (
            <div className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <select
                value={selectedCameraId}
                onChange={(e) => setSelectedCameraId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.id} value={cam.id}>
                    {cam.label || `Câmera ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            id={scannerId}
            className="min-h-[280px] w-full overflow-hidden rounded-xl bg-black"
          />

          {starting && !error && (
            <p className="text-center text-xs text-slate-400">
              Iniciando câmera em HD... centralize o QR Code ou código de barras no quadrado.
            </p>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{error}</span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleScanPhoto(e.target.files?.[0])}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
            >
              <ImagePlus className="h-4 w-4 text-emerald-400" />
              Ler QR/Código de Foto
            </button>
            {isNativeApp() && (
              <button
                type="button"
                onClick={() => {
                  setUseWebFallback(false);
                  setNativeAttempt((n) => n + 1);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                <ScanLine className="h-4 w-4" />
                Scanner Google
              </button>
            )}
          </div>

          <p className="text-center text-[11px] text-slate-500">
            Compatível com QR Code, Mercado Livre, Shopee, Amazon e Correios (Code128, EAN, DataMatrix).
          </p>
        </div>
      </div>
    </div>
  );
}
