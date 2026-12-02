import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X, AlertTriangle } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const scannerId = `barcode-reader-${useId().replace(/:/g, '')}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setError(null);
    setStarting(true);

    const startScanner = async () => {
      try {
        const scanner = new Html5Qrcode(scannerId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.QR_CODE,
            Html5QrcodeSupportedFormats.DATA_MATRIX,
            Html5QrcodeSupportedFormats.PDF_417,
          ],
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: { width: 280, height: 150 },
          },
          (decodedText) => {
            if (cancelled) return;
            cancelled = true;
            onDetected(decodedText.trim());
            void scanner
              .stop()
              .then(() => scanner.clear())
              .catch(() => {});
            onClose();
          },
          () => {
            // Ignore frame-by-frame miss errors
          },
        );
        if (!cancelled) setStarting(false);
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          setError(
            err instanceof Error
              ? `Não foi possível acessar a câmera: ${err.message}. Verifique a permissão do navegador (HTTPS ou localhost) ou use um leitor USB/Bluetooth.`
              : 'Erro ao iniciar a câmera.',
          );
        }
      }
    };

    const timer = setTimeout(() => void startScanner(), 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      const s = scannerRef.current;
      scannerRef.current = null;
      if (s && s.isScanning) {
        void s
          .stop()
          .then(() => s.clear())
          .catch(() => {});
      }
    };
  }, [open, onClose, onDetected, scannerId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-emerald-400">
            <Camera className="h-5 w-5" />
            <h3 className="font-semibold text-white">Leitor de Código de Barras / QR</h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4">
          <div
            id={scannerId}
            className="min-h-[260px] w-full overflow-hidden rounded-xl bg-black"
          />

          {starting && !error && (
            <p className="mt-3 text-center text-sm text-slate-400">
              Iniciando câmera traseira... aponte para o código de barras ou QR Code da etiqueta.
            </p>
          )}

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{error}</span>
            </div>
          )}

          <p className="mt-3 text-center text-xs text-slate-500">
            Compatível com Mercado Livre, Shopee, Amazon, Correios (Code128, EAN, QR, DataMatrix).
          </p>
        </div>
      </div>
    </div>
  );
}
