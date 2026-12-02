import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Package,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { PackageRecord } from '@shared/types';
import {
  api,
  carrierBadgeClasses,
  formatDateTimeBR,
  formatPhoneBR,
  hoursSince,
} from '../lib/api';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';

interface PackagesViewProps {
  selectedCondoId: number | null;
  overdueHours: number;
  refreshTrigger: number;
  onOpenPickup: (pkg: PackageRecord) => void;
  onRemind: (pkg: PackageRecord) => void;
  onDeleted: () => void;
}

export function PackagesView({
  selectedCondoId,
  overdueHours,
  refreshTrigger,
  onOpenPickup,
  onRemind,
  onDeleted,
}: PackagesViewProps) {
  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('awaiting_pickup');
  const [carrierFilter, setCarrierFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [detailPkg, setDetailPkg] = useState<PackageRecord | null>(null);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .getPackages({
          condominiumId: selectedCondoId,
          status: statusFilter,
          carrier: carrierFilter,
          q: query,
        })
        .then(setPackages)
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 120);
    return () => clearTimeout(timer);
  }, [selectedCondoId, statusFilter, carrierFilter, query, refreshTrigger]);

  const handleScanLookup = async (code: string) => {
    setQuery(code);
    try {
      const res = await api.lookupBarcode(code, selectedCondoId);
      if (res.existingPackage && res.existingPackage.status === 'awaiting_pickup') {
        onOpenPickup(res.existingPackage);
      }
    } catch {
      // ignore
    }
  };

  const handleDelete = async (pkg: PackageRecord) => {
    if (!confirm(`Remover o registro da encomenda ${pkg.tracking_code} de ${pkg.resident_name}?`)) {
      return;
    }
    await api.deletePackage(pkg.id);
    onDeleted();
  };

  const tabs = [
    { id: 'awaiting_pickup', label: 'Aguardando Retirada' },
    { id: 'overdue', label: `Atrasadas (>${overdueHours}h)` },
    { id: 'picked_up', label: 'Retiradas' },
    { id: 'all', label: 'Todas' },
  ];

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setStatusFilter(t.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                statusFilter === t.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) {
                  void handleScanLookup(query.trim());
                }
              }}
              placeholder="Buscar por nome, apartamento, código de rastreio ou PIN de 4 dígitos..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <select
            value={carrierFilter}
            onChange={(e) => setCarrierFilter(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">Todas as Lojas</option>
            <option value="Mercado Livre">Mercado Livre</option>
            <option value="Shopee">Shopee</option>
            <option value="Amazon">Amazon</option>
            <option value="Correios">Correios</option>
            <option value="Jadlog">Jadlog</option>
            <option value="Loggi">Loggi</option>
            <option value="Outro">Outro</option>
          </select>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400"
          >
            <Camera className="h-4 w-4" />
            Bipar p/ Baixa
          </button>
        </div>
      </div>

      {/* Packages List */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
            />
          ))}
        </div>
      ) : packages.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-600" />
          <h3 className="mt-3 font-semibold text-slate-300">Nenhuma encomenda encontrada</h3>
          <p className="mt-1 text-xs text-slate-500">
            Ajuste os filtros ou registre uma nova entrega na aba "Receber".
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {packages.map((pkg) => {
            const elapsed = hoursSince(pkg.received_at);
            const isOverdue = pkg.status === 'awaiting_pickup' && elapsed >= overdueHours;

            return (
              <div
                key={pkg.id}
                className={`rounded-2xl border p-4 transition ${
                  isOverdue
                    ? 'border-amber-500/35 bg-amber-500/5'
                    : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-white">
                        {pkg.resident_name}
                      </span>
                      <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-200">
                        {pkg.block} Apto {pkg.unit}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${carrierBadgeClasses(pkg.carrier)}`}
                      >
                        {pkg.carrier}
                      </span>
                      {pkg.status === 'picked_up' ? (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          Retirada
                        </span>
                      ) : isOverdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                          <Clock className="h-3 w-3" />
                          Atrasada ({elapsed}h)
                        </span>
                      ) : (
                        <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-300">
                          Aguardando
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span className="text-slate-300">{pkg.condominium_name}</span>
                      <span>
                        Rastreio:{' '}
                        <strong className="font-mono text-slate-200">{pkg.tracking_code}</strong>
                      </span>
                      <span>
                        PIN:{' '}
                        <strong className="font-mono text-emerald-300">{pkg.pickup_pin}</strong>
                      </span>
                      <span>Local: {pkg.storage_location}</span>
                      <span>Recebida: {formatDateTimeBR(pkg.received_at)}</span>
                    </div>

                    {pkg.status === 'picked_up' && (
                      <p className="text-xs text-emerald-300/90">
                        Retirada em {formatDateTimeBR(pkg.picked_up_at)} por{' '}
                        <strong>{pkg.picked_up_by}</strong>
                        {pkg.picked_up_doc ? ` (${pkg.picked_up_doc})` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      onClick={() => setDetailPkg(pkg)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Detalhes
                    </button>

                    {pkg.status === 'awaiting_pickup' && (
                      <>
                        <button
                          onClick={() => onRemind(pkg)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                          title="Enviar lembrete no WhatsApp"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Cobrar {pkg.reminder_count > 0 ? `(${pkg.reminder_count})` : ''}
                        </button>
                        <button
                          onClick={() => onOpenPickup(pkg)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Dar Baixa
                        </button>
                      </>
                    )}

                    <button
                      onClick={() => void handleDelete(pkg)}
                      className="rounded-xl p-2 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                      title="Excluir registro"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {detailPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div>
                <h3 className="font-semibold text-white">Detalhes da Encomenda</h3>
                <p className="text-xs text-slate-400">{detailPkg.condominium_name}</p>
              </div>
              <button
                onClick={() => setDetailPkg(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-[75vh] space-y-3 overflow-y-auto p-5 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs">
                <div>
                  <span className="text-slate-500">Destinatário</span>
                  <div className="font-semibold text-white">{detailPkg.resident_name}</div>
                </div>
                <div>
                  <span className="text-slate-500">Unidade</span>
                  <div className="font-semibold text-white">
                    {detailPkg.block} Apto {detailPkg.unit}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">WhatsApp</span>
                  <div className="font-mono text-slate-200">
                    {formatPhoneBR(detailPkg.resident_whatsapp)}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Loja / Transportadora</span>
                  <div className="font-semibold text-white">{detailPkg.carrier}</div>
                </div>
                <div>
                  <span className="text-slate-500">Código de Rastreio</span>
                  <div className="font-mono text-slate-200">{detailPkg.tracking_code}</div>
                </div>
                <div>
                  <span className="text-slate-500">PIN de Retirada</span>
                  <div className="font-mono font-bold text-emerald-400">{detailPkg.pickup_pin}</div>
                </div>
                <div>
                  <span className="text-slate-500">Local Guardado</span>
                  <div className="text-slate-200">{detailPkg.storage_location}</div>
                </div>
                <div>
                  <span className="text-slate-500">Recebido por</span>
                  <div className="text-slate-200">{detailPkg.received_by}</div>
                </div>
              </div>

              {detailPkg.notes && (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
                  <strong className="text-slate-400">Observações:</strong> {detailPkg.notes}
                </div>
              )}

              {detailPkg.label_image && (
                <div>
                  <div className="mb-1 text-xs font-medium text-slate-400">
                    Foto da Etiqueta Capturada
                  </div>
                  <img
                    src={detailPkg.label_image}
                    alt="Etiqueta"
                    className="max-h-60 w-full rounded-xl border border-slate-800 bg-black object-contain"
                  />
                </div>
              )}

              {detailPkg.pickup_signature && (
                <div>
                  <div className="mb-1 text-xs font-medium text-slate-400">
                    Assinatura Digital na Retirada ({detailPkg.picked_up_by})
                  </div>
                  <img
                    src={detailPkg.pickup_signature}
                    alt="Assinatura"
                    className="h-32 w-full rounded-xl border border-slate-800 bg-slate-950 object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => void handleScanLookup(code)}
      />
    </div>
  );
}
