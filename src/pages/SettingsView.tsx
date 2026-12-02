import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  MessageCircle,
  RefreshCw,
  Save,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { AppSettings, WhatsAppProviderType } from '@shared/types';
import { api } from '../lib/api';

interface SettingsViewProps {
  settings: AppSettings | null;
  onSaved: (updated: AppSettings) => void;
  onToast: (msg: string) => void;
}

export function SettingsView({ settings, onSaved, onToast }: SettingsViewProps) {
  const [form, setForm] = useState<AppSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiTestMsg, setGeminiTestMsg] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [syncingWinker, setSyncingWinker] = useState(false);
  const [winkerResult, setWinkerResult] = useState<string | null>(null);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  if (!form) return null;

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      setForm(updated);
      onSaved(updated);
      onToast('Configurações salvas com sucesso!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiTestMsg(null);
    try {
      const res = await api.testGemini(form.geminiApiKey, form.geminiModel);
      setGeminiTestMsg({ ok: res.ok, text: res.message });
    } catch (err) {
      setGeminiTestMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Erro ao testar Gemini.',
      });
    } finally {
      setTestingGemini(false);
    }
  };

  const handleSyncWinker = async () => {
    setSyncingWinker(true);
    setWinkerResult(null);
    try {
      const res = await api.syncWinker();
      setWinkerResult(res.message);
      const fresh = await api.getSettings();
      setForm(fresh);
      onSaved(fresh);
    } catch (err) {
      setWinkerResult(err instanceof Error ? err.message : 'Erro ao testar Winker.');
    } finally {
      setSyncingWinker(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Gemini Vision AI */}
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white">Google Gemini IA — Leitura de Etiquetas</h3>
              <p className="text-xs text-slate-400">
                Extrai automaticamente destinatário, bloco, apartamento, rastreio e loja da foto da etiqueta.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Chave da API Google Gemini (GEMINI_API_KEY)
            </label>
            <input
              type="password"
              value={form.geminiApiKey}
              onChange={(e) => update('geminiApiKey', e.target.value)}
              placeholder="Cole sua chave AIzaSy... do Google AI Studio"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Modelo Gemini</label>
            <select
              value={form.geminiModel}
              onChange={(e) => update('geminiModel', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              <option value="gemini-2.5-flash">gemini-2.5-flash (Recomendado · Rápido)</option>
              <option value="gemini-2.0-flash">gemini-2.0-flash</option>
              <option value="gemini-2.5-pro">gemini-2.5-pro (Alta precisão)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={testingGemini}
            onClick={() => void handleTestGemini()}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {testingGemini ? 'Testando conexão...' : 'Testar Conexão Gemini'}
          </button>
          <span className="text-xs text-slate-500">
            Crie sua chave gratuitamente em aistudio.google.com
          </span>
        </div>

        {geminiTestMsg && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              geminiTestMsg.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
            }`}
          >
            {geminiTestMsg.text}
          </div>
        )}
      </div>

      {/* WhatsApp Provider */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-semibold text-white">Integração de WhatsApp (Plugável)</h3>
            <p className="text-xs text-slate-400">
              Use o Simulador Local durante os testes e depois ative Meta Cloud API, Evolution API ou Z-API.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { id: 'simulator', label: 'Simulador Local', sub: 'Sem custo · Testes' },
              { id: 'meta_cloud', label: 'Meta Cloud API', sub: 'Oficial WhatsApp' },
              { id: 'evolution', label: 'Evolution API', sub: 'Número próprio' },
              { id: 'zapi', label: 'Z-API', sub: 'Gateway gerenciado' },
            ] as Array<{ id: WhatsAppProviderType; label: string; sub: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => update('whatsappProvider', p.id)}
              className={`rounded-xl border p-3 text-left transition ${
                form.whatsappProvider === p.id
                  ? 'border-emerald-500 bg-emerald-500/15 text-white'
                  : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold">{p.label}</div>
              <div className="mt-0.5 text-[11px] text-slate-400">{p.sub}</div>
            </button>
          ))}
        </div>

        {form.whatsappProvider === 'meta_cloud' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Meta Access Token</label>
              <input
                type="password"
                value={form.metaAccessToken}
                onChange={(e) => update('metaAccessToken', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Phone Number ID</label>
              <input
                type="text"
                value={form.metaPhoneNumberId}
                onChange={(e) => update('metaPhoneNumberId', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        )}

        {form.whatsappProvider === 'evolution' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">URL da Evolution API</label>
              <input
                type="text"
                value={form.evolutionApiUrl}
                onChange={(e) => update('evolutionApiUrl', e.target.value)}
                placeholder="https://evo.tecnews.com.br"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">API Key</label>
              <input
                type="password"
                value={form.evolutionApiKey}
                onChange={(e) => update('evolutionApiKey', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Nome da Instância</label>
              <input
                type="text"
                value={form.evolutionInstance}
                onChange={(e) => update('evolutionInstance', e.target.value)}
                placeholder="tecnews-portaria"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        )}

        {form.whatsappProvider === 'zapi' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Z-API Instance ID</label>
              <input
                type="text"
                value={form.zapiInstanceId}
                onChange={(e) => update('zapiInstanceId', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Z-API Token</label>
              <input
                type="password"
                value={form.zapiToken}
                onChange={(e) => update('zapiToken', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Client-Token (opcional)</label>
              <input
                type="password"
                value={form.zapiClientToken}
                onChange={(e) => update('zapiClientToken', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
          </div>
        )}

        {/* Message Templates */}
        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className="text-xs font-semibold text-slate-300">
            Modelos de Mensagem Automática{' '}
            <span className="font-normal text-slate-500">
              (variáveis: {'{{empresa}}, {{condominio}}, {{morador}}, {{unidade}}, {{transportadora}}, {{rastreio}}, {{pin}}, {{local}}'})
            </span>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Mensagem de Chegada na Portaria
            </label>
            <textarea
              rows={4}
              value={form.arrivalTemplate}
              onChange={(e) => update('arrivalTemplate', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Mensagem de Lembrete (Atraso)
              </label>
              <textarea
                rows={4}
                value={form.reminderTemplate}
                onChange={(e) => update('reminderTemplate', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Comprovante de Retirada
              </label>
              <textarea
                rows={4}
                value={form.pickupTemplate}
                onChange={(e) => update('pickupTemplate', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Winker Integration Ready Adapter */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-white">
                Integração Winker (Adaptador Pronto)
              </h3>
              <p className="text-xs text-slate-400">
                Estrutura pronta para sincronizar condomínios e moradores do Winker assim que as credenciais forem liberadas.
              </p>
            </div>
          </div>
          {form.winkerLastSync && (
            <span className="rounded-full bg-slate-800 px-3 py-1 text-[11px] text-slate-300">
              Última sinc: {form.winkerLastSync}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">URL da API Winker</label>
            <input
              type="text"
              value={form.winkerApiUrl}
              onChange={(e) => update('winkerApiUrl', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Token API Winker</label>
            <input
              type="password"
              value={form.winkerApiToken}
              onChange={(e) => update('winkerApiToken', e.target.value)}
              placeholder="Aguardando liberação..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="flex items-end">
            <label className="flex w-full items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.winkerEnabled}
                onChange={(e) => update('winkerEnabled', e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Ativar sincronização real Winker
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={syncingWinker}
            onClick={() => void handleSyncWinker()}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-xs font-semibold text-violet-300 hover:bg-violet-500/20"
          >
            <RefreshCw className={`h-4 w-4 ${syncingWinker ? 'animate-spin' : ''}`} />
            Testar Sincronização Winker
          </button>
        </div>

        {winkerResult && (
          <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-3.5 py-2.5 text-xs text-violet-200">
            {winkerResult}
          </div>
        )}
      </div>

      {/* General Company Settings */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-slate-400" />
          <h3 className="font-semibold text-white">Parâmetros Gerais</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Nome da Empresa</label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => update('companyName', e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Alerta de Encomenda Atrasada após (horas)
            </label>
            <input
              type="number"
              min={1}
              max={720}
              value={form.overdueHours}
              onChange={(e) => update('overdueHours', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Salvar Todas as Configurações'}
        </button>
      </div>
    </form>
  );
}
