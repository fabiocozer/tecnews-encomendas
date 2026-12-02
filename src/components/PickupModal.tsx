import { useState } from 'react';
import { CheckCircle2, KeyRound, MessageCircle, ShieldCheck, X } from 'lucide-react';
import type { PackageRecord } from '@shared/types';
import { api, carrierBadgeClasses, formatDateTimeBR } from '../lib/api';
import { SignaturePad } from './SignaturePad';

interface PickupModalProps {
  pkg: PackageRecord | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function PickupModal({ pkg, onClose, onSuccess }: PickupModalProps) {
  const [pickedUpBy, setPickedUpBy] = useState(pkg?.resident_name || '');
  const [pickedUpDoc, setPickedUpDoc] = useState('');
  const [pin, setPin] = useState('');
  const [skipPinCheck, setSkipPinCheck] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [sendReceipt, setSendReceipt] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!pkg) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!skipPinCheck && !pin.trim()) {
      setError('Digite o PIN de 4 dígitos informado pelo morador ou marque "Validar sem PIN".');
      return;
    }

    setLoading(true);
    try {
      await api.pickupPackage(pkg.id, {
        picked_up_by: pickedUpBy,
        picked_up_doc: pickedUpDoc,
        pin,
        skip_pin_check: skipPinCheck,
        pickup_signature: signature,
        send_whatsapp_receipt: sendReceipt,
      });
      onSuccess(
        `Retirada registrada para ${pkg.resident_name}${sendReceipt ? ' e comprovante enviado no WhatsApp!' : '!'}`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar retirada.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Baixa de Encomenda (Retirada)</h3>
              <p className="text-xs text-slate-400">{pkg.condominium_name}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Package summary */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-white">{pkg.resident_name}</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${carrierBadgeClasses(pkg.carrier)}`}
              >
                {pkg.carrier}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>
                Unidade: <strong className="text-slate-200">{pkg.block} {pkg.unit}</strong>
              </span>
              <span>
                Rastreio: <strong className="font-mono text-slate-200">{pkg.tracking_code}</strong>
              </span>
              <span>
                Local: <strong className="text-slate-200">{pkg.storage_location}</strong>
              </span>
              <span>Chegou em: {formatDateTimeBR(pkg.received_at)}</span>
            </div>
          </div>

          {/* PIN validation */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <KeyRound className="h-4 w-4 text-emerald-400" />
                PIN de Retirada (enviado no WhatsApp)
              </label>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                PIN do sistema: {pkg.pickup_pin}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                disabled={skipPinCheck}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Ex: 4821"
                className="w-36 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-center font-mono text-lg tracking-widest text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none disabled:opacity-40"
              />
              <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipPinCheck}
                  onChange={(e) => setSkipPinCheck(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-emerald-500"
                />
                Validar sem PIN (identificação presencial)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Nome de quem retirou *
              </label>
              <input
                type="text"
                required
                value={pickedUpBy}
                onChange={(e) => setPickedUpBy(e.target.value)}
                placeholder="Morador ou pessoa autorizada"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Documento / Parentesco (opcional)
              </label>
              <input
                type="text"
                value={pickedUpDoc}
                onChange={(e) => setPickedUpDoc(e.target.value)}
                placeholder="Ex: Próprio, Esposa, RG..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <SignaturePad onChange={setSignature} />

          <label className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-2.5 text-xs text-emerald-200 cursor-pointer">
            <input
              type="checkbox"
              checked={sendReceipt}
              onChange={(e) => setSendReceipt(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <MessageCircle className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>Enviar comprovante automático de retirada no WhatsApp do morador</span>
          </label>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" />
              {loading ? 'Confirmando...' : 'Confirmar Retirada'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
