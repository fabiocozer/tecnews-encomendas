import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  LayoutDashboard,
  MessageCircle,
  Package,
  QrCode,
  Server,
  Settings,
  Shield,
  Sparkles,
  Users,
  WifiOff,
} from 'lucide-react';
import type {
  AppSettings,
  Condominium,
  DashboardSummary,
  PackageRecord,
} from '@shared/types';
import { api, getApiBaseUrl, isOfflineDemoMode } from './lib/api';
import { DashboardView } from './pages/DashboardView';
import { ReceivePackageView } from './pages/ReceivePackageView';
import { PackagesView } from './pages/PackagesView';
import { ResidentsCondosView } from './pages/ResidentsCondosView';
import { WhatsAppView } from './pages/WhatsAppView';
import { SettingsView } from './pages/SettingsView';
import { PickupModal } from './components/PickupModal';
import { ServerConfigModal } from './components/ServerConfigModal';

type TabId = 'dashboard' | 'receive' | 'packages' | 'residents' | 'whatsapp' | 'settings';

const NAV_ITEMS: Array<{ id: TabId; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Painel Central', shortLabel: 'Painel', icon: LayoutDashboard },
  { id: 'receive', label: 'Receber Encomenda', shortLabel: 'Receber', icon: QrCode },
  { id: 'packages', label: 'Encomendas & Baixa', shortLabel: 'Pacotes', icon: Package },
  { id: 'residents', label: 'Moradores & Condos', shortLabel: 'Cadastros', icon: Users },
  { id: 'whatsapp', label: 'WhatsApp', shortLabel: 'WhatsApp', icon: MessageCircle },
  { id: 'settings', label: 'Configurações', shortLabel: 'Config', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [condominiums, setCondominiums] = useState<Condominium[]>([]);
  const [selectedCondoId, setSelectedCondoId] = useState<number | null>(null);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [pickupPkg, setPickupPkg] = useState<PackageRecord | null>(null);
  const [serverModalOpen, setServerModalOpen] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  const loadCoreData = useCallback(async () => {
    setLoadingDashboard(true);
    try {
      const [condos, dash, cfg] = await Promise.all([
        api.getCondominiums(),
        api.getDashboard(selectedCondoId),
        api.getSettings(),
      ]);
      setCondominiums(Array.isArray(condos) ? condos : []);
      setDashboard(dash && typeof dash === 'object' ? dash : null);
      setSettings(cfg && typeof cfg === 'object' ? cfg : null);
      setConnectionError(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao carregar dados do servidor.';
      setConnectionError(msg);
      showToast(msg);
    } finally {
      setLoadingDashboard(false);
    }
  }, [selectedCondoId, showToast]);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData, refreshTrigger]);

  const triggerRefresh = () => setRefreshTrigger((n) => n + 1);

  const handleRemind = async (pkg: PackageRecord) => {
    try {
      await api.remindPackage(pkg.id);
      triggerRefresh();
      showToast(`Lembrete enviado via WhatsApp para ${pkg.resident_name}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar lembrete.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-800/90 bg-slate-950/95 lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">
              Tecnews <span className="text-emerald-400">Pack</span>
            </div>
            <div className="text-[11px] text-slate-400">Portaria Virtual · Entregas</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {item.id === 'packages' && dashboard && dashboard.awaitingPickup > 0 && (
                  <span className="ml-auto rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                    {dashboard.awaitingPickup}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Status Footer */}
        <div className="border-t border-slate-800/80 p-4 space-y-2 text-[11px]">
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Gemini OCR
            </span>
            <span
              className={
                settings?.geminiApiKeyConfigured
                  ? 'font-semibold text-emerald-400'
                  : 'text-amber-300'
              }
            >
              {settings?.geminiApiKeyConfigured ? 'Ativo' : 'Pendente'}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5">
              <MessageCircle className="h-3.5 w-3.5 text-sky-400" />
              WhatsApp
            </span>
            <span className="font-semibold text-sky-300 uppercase">
              {settings?.whatsappProvider === 'simulator'
                ? 'Simulador'
                : settings?.whatsappProvider || 'Simulador'}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Integração Winker</span>
            <span className="text-violet-300">
              {settings?.winkerEnabled ? 'Ativa' : 'Base Local'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
                <Shield className="h-4 w-4" />
              </div>
              <span className="font-bold text-white">
                Tecnews <span className="text-emerald-400">Pack</span>
              </span>
            </div>

            <div className="hidden lg:block">
              <h1 className="text-base font-semibold text-white">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              </h1>
            </div>

            {/* Global Condominium Selector + Server button */}
            <div className="flex items-center gap-2">
              <Building2 className="hidden h-4 w-4 text-emerald-400 sm:block" />
              <select
                value={selectedCondoId ?? ''}
                onChange={(e) =>
                  setSelectedCondoId(e.target.value ? Number(e.target.value) : null)
                }
                className="max-w-[190px] sm:max-w-xs rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-white focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Todos os Condomínios ({condominiums.length})</option>
                {condominiums.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setServerModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-300 hover:border-sky-500/40 hover:text-sky-300"
                title="Configurar endereço do servidor (App Android / Rede)"
              >
                <Server className="h-3.5 w-3.5 text-sky-400" />
                <span className="hidden sm:inline">Servidor</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          {isOfflineDemoMode() && (
            <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs text-sky-100 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-semibold text-sky-200">
                  Modo Demonstração Local no Celular (Dados Fictícios)
                </div>
                <div className="text-sky-200/80">
                  Você já pode testar todas as telas aqui. Para sincronizar com o servidor da central e usar Gemini IA, conecte no botão ao lado.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setServerModalOpen(true)}
                className="shrink-0 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
              >
                Conectar Servidor
              </button>
            </div>
          )}

          {connectionError && (
            <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <WifiOff className="h-5 w-5 shrink-0 text-rose-400" />
                <div>
                  <div className="font-semibold text-rose-100">
                    Sem conexão com o servidor Tecnews
                  </div>
                  <div className="text-rose-200/80">
                    {getApiBaseUrl()
                      ? `Endereço atual: ${getApiBaseUrl()} — verifique se o servidor está ativo.`
                      : 'No aplicativo Android, informe o IP ou endereço do servidor Tecnews.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setServerModalOpen(true)}
                className="shrink-0 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-400"
              >
                Configurar Servidor
              </button>
            </div>
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loadingDashboard}
              onNavigate={(tab) => setActiveTab(tab as TabId)}
              onSelectCondo={(id) => setSelectedCondoId(id)}
              onOpenPickup={(pkg) => setPickupPkg(pkg)}
              onRemind={(pkg) => void handleRemind(pkg)}
            />
          )}

          {activeTab === 'receive' && (
            <ReceivePackageView
              condominiums={condominiums}
              selectedCondoId={selectedCondoId}
              geminiConfigured={Boolean(settings?.geminiApiKeyConfigured)}
              onPackageCreated={(pkg, msg) => {
                triggerRefresh();
                showToast(
                  msg
                    ? `Encomenda de ${pkg.resident_name} registrada e WhatsApp enviado (PIN ${pkg.pickup_pin})!`
                    : `Encomenda de ${pkg.resident_name} registrada (PIN ${pkg.pickup_pin})!`,
                );
              }}
              onOpenPickup={(pkg) => setPickupPkg(pkg)}
              onNavigateSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'packages' && (
            <PackagesView
              selectedCondoId={selectedCondoId}
              overdueHours={settings?.overdueHours || 48}
              refreshTrigger={refreshTrigger}
              onOpenPickup={(pkg) => setPickupPkg(pkg)}
              onRemind={(pkg) => void handleRemind(pkg)}
              onDeleted={() => {
                triggerRefresh();
                showToast('Registro de encomenda removido.');
              }}
            />
          )}

          {activeTab === 'residents' && (
            <ResidentsCondosView
              condominiums={condominiums}
              selectedCondoId={selectedCondoId}
              onDataChanged={triggerRefresh}
              onToast={showToast}
            />
          )}

          {activeTab === 'whatsapp' && (
            <WhatsAppView
              selectedCondoId={selectedCondoId}
              provider={settings?.whatsappProvider || 'simulator'}
              refreshTrigger={refreshTrigger}
              onToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onSaved={(updated) => {
                setSettings(updated);
                triggerRefresh();
              }}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-slate-800 bg-slate-950/95 px-1 py-1.5 backdrop-blur-md lg:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-medium ${
                active ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Pickup Modal */}
      <PickupModal
        pkg={pickupPkg}
        onClose={() => setPickupPkg(null)}
        onSuccess={(msg) => {
          triggerRefresh();
          showToast(msg);
        }}
      />

      {/* Server Config Modal (for Android APK & remote servers) */}
      <ServerConfigModal
        open={serverModalOpen}
        onClose={() => setServerModalOpen(false)}
        onSaved={() => {
          triggerRefresh();
          showToast('Endereço do servidor atualizado!');
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 right-4 z-50 max-w-sm rounded-xl border border-emerald-500/40 bg-slate-900 px-4 py-3 text-xs font-medium text-emerald-200 shadow-2xl lg:bottom-5">
          {toast}
        </div>
      )}
    </div>
  );
}
