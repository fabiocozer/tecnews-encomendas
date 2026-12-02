import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  MessageCircle,
  Package,
  PackageCheck,
  QrCode,
  Send,
  Truck,
} from 'lucide-react';
import type { DashboardSummary, PackageRecord } from '@shared/types';
import {
  carrierBadgeClasses,
  formatDateTimeBR,
  hoursSince,
} from '../lib/api';

interface DashboardViewProps {
  data: DashboardSummary | null;
  loading: boolean;
  onNavigate: (tab: string) => void;
  onSelectCondo: (condoId: number | null) => void;
  onOpenPickup: (pkg: PackageRecord) => void;
  onRemind: (pkg: PackageRecord) => void;
}

export function DashboardView({
  data,
  loading,
  onNavigate,
  onSelectCondo,
  onOpenPickup,
  onRemind,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
          />
        ))}
      </div>
    );
  }

  if (!data) return null;

  const kpis = [
    {
      label: 'Aguardando Retirada',
      value: data.awaitingPickup,
      sub: 'Na portaria agora',
      icon: Package,
      accent: 'text-sky-400 bg-sky-500/15 border-sky-500/20',
    },
    {
      label: 'Recebidas Hoje',
      value: data.receivedToday,
      sub: `${data.whatsappSentToday} avisos WhatsApp hoje`,
      icon: Truck,
      accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/20',
    },
    {
      label: `Atrasadas (>${data.overdueHoursThreshold}h)`,
      value: data.overdueCount,
      sub: 'Recomenda-se cobrar morador',
      icon: AlertTriangle,
      accent:
        data.overdueCount > 0
          ? 'text-amber-400 bg-amber-500/15 border-amber-500/30'
          : 'text-slate-400 bg-slate-800 border-slate-700',
    },
    {
      label: 'Retiradas no Mês',
      value: data.pickedUpMonth,
      sub: `${data.totalResidents} moradores ativos`,
      icon: PackageCheck,
      accent: 'text-violet-400 bg-violet-500/15 border-violet-500/20',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Action Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/60 p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              Central Multi-Condomínios · Tecnews Portaria Virtual
            </span>
            <h2 className="mt-2.5 text-xl font-bold text-white sm:text-2xl">
              Controle Inteligente de Encomendas
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Bipe o código de barras ou fotografe a etiqueta (Mercado Livre, Shopee, Amazon,
              Correios). A IA Gemini identifica o morador e dispara o WhatsApp automaticamente.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigate('receive')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400"
            >
              <QrCode className="h-4 w-4" />
              Receber Encomenda
            </button>
            <button
              onClick={() => onNavigate('packages')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-3 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              Dar Baixa / Consultar
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <span className="text-xs font-medium text-slate-400">{kpi.label}</span>
                <div className={`rounded-xl border p-2 ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-white sm:text-3xl">{kpi.value}</div>
              <div className="mt-1 text-xs text-slate-400">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Overdue Packages Alert */}
      {data.overduePackages.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-300">
              <Clock className="h-5 w-5" />
              <h3 className="font-semibold">
                Encomendas paradas há mais de {data.overdueHoursThreshold}h ({data.overduePackages.length})
              </h3>
            </div>
            <span className="text-xs text-amber-200/70">Evite acúmulo na portaria</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.overduePackages.map((pkg) => (
              <div
                key={pkg.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/20 bg-slate-900/90 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white">{pkg.resident_name}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${carrierBadgeClasses(pkg.carrier)}`}
                    >
                      {pkg.carrier}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {pkg.condominium_name} · {pkg.block} Apto {pkg.unit} ·{' '}
                    <span className="text-amber-300 font-medium">
                      há {hoursSince(pkg.received_at)}h
                    </span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {pkg.tracking_code} · PIN {pkg.pickup_pin}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => onRemind(pkg)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Cobrar WhatsApp
                  </button>
                  <button
                    onClick={() => onOpenPickup(pkg)}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                  >
                    Dar Baixa
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Condominiums Grid + Carrier Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-emerald-400" />
              <h3 className="font-semibold text-white">Condomínios Administrados</h3>
            </div>
            <button
              onClick={() => onNavigate('residents')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
            >
              Gerenciar cadastros →
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.byCondominium.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  onSelectCondo(c.id);
                  onNavigate('packages');
                }}
                className="group rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-left transition hover:border-emerald-500/40 hover:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-semibold text-white group-hover:text-emerald-300">
                    {c.name}
                  </h4>
                  {c.overdue > 0 && (
                    <span className="shrink-0 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                      {c.overdue} atrasada{c.overdue > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-center gap-4 text-xs text-slate-400">
                  <span>
                    <strong className="text-white">{c.awaiting}</strong> aguardando
                  </span>
                  <span>
                    <strong className="text-emerald-400">{c.receivedToday}</strong> hoje
                  </span>
                  <span>
                    <strong className="text-slate-200">{c.residents}</strong> moradores
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Truck className="h-5 w-5 text-sky-400" />
            <h3 className="font-semibold text-white">Na Portaria por Loja</h3>
          </div>
          {data.byCarrier.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma encomenda pendente no momento.</p>
          ) : (
            <div className="space-y-3">
              {data.byCarrier.map((item) => {
                const pct = Math.max(
                  12,
                  Math.round((item.count / Math.max(data.awaitingPickup, 1)) * 100),
                );
                return (
                  <div key={item.carrier}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">{item.carrier}</span>
                      <span className="font-semibold text-white">{item.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-400">
            <div className="flex items-center gap-2 font-medium text-slate-200">
              <MessageCircle className="h-4 w-4 text-emerald-400" />
              WhatsApp Automático
            </div>
            <p className="mt-1">
              Todas as chegadas disparam aviso imediato com PIN de retirada. Acompanhe os envios na
              aba <strong>WhatsApp</strong>.
            </p>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold text-white">Últimas Movimentações</h3>
          <button
            onClick={() => onNavigate('packages')}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
          >
            Ver todas →
          </button>
        </div>
        <div className="divide-y divide-slate-800/80">
          {data.recentPackages.map((pkg) => (
            <div
              key={pkg.id}
              className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-white">{pkg.resident_name}</span>
                  <span className="text-xs text-slate-400">
                    {pkg.block} Apto {pkg.unit}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] ${carrierBadgeClasses(pkg.carrier)}`}
                  >
                    {pkg.carrier}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {pkg.condominium_name} · {pkg.tracking_code} · {formatDateTimeBR(pkg.received_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {pkg.status === 'picked_up' ? (
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                    Retirada
                  </span>
                ) : (
                  <button
                    onClick={() => onOpenPickup(pkg)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-white hover:border-emerald-500/40 hover:text-emerald-300"
                  >
                    PIN {pkg.pickup_pin} · Dar Baixa
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
