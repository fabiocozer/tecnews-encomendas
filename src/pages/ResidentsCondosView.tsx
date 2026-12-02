import { useEffect, useState } from 'react';
import {
  Building2,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Condominium, Resident } from '@shared/types';
import { api, formatPhoneBR } from '../lib/api';

interface ResidentsCondosViewProps {
  condominiums: Condominium[];
  selectedCondoId: number | null;
  onDataChanged: () => void;
  onToast: (msg: string) => void;
}

export function ResidentsCondosView({
  condominiums,
  selectedCondoId,
  onDataChanged,
  onToast,
}: ResidentsCondosViewProps) {
  const [subTab, setSubTab] = useState<'residents' | 'condos' | 'csv'>('residents');
  const [residents, setResidents] = useState<Resident[]>([]);
  const [filterCondo, setFilterCondo] = useState<number | null>(selectedCondoId);
  const [search, setSearch] = useState('');

  // New Resident Form
  const [resCondoId, setResCondoId] = useState<number>(
    selectedCondoId || condominiums[0]?.id || 1,
  );
  const [resName, setResName] = useState('');
  const [resBlock, setResBlock] = useState('');
  const [resUnit, setResUnit] = useState('');
  const [resWhatsapp, setResWhatsapp] = useState('');
  const [resNotes, setResNotes] = useState('');

  // New Condo Form
  const [condoName, setCondoName] = useState('');
  const [condoAddress, setCondoAddress] = useState('');
  const [condoCity, setCondoCity] = useState('Curitiba - PR');
  const [condoPhone, setCondoPhone] = useState('');
  const [condoWinkerId, setCondoWinkerId] = useState('');

  // CSV Import
  const [csvCondoId, setCsvCondoId] = useState<number>(
    selectedCondoId || condominiums[0]?.id || 1,
  );
  const [csvText, setCsvText] = useState(
    'nome;bloco;unidade;whatsapp;email;observacao\nJoão Pedro Santos;Bloco A;305;41998887766;joao@email.com;Importado via CSV\nMaria Clara Lima;Bloco B;410;41997776655;maria@email.com;',
  );
  const [csvResult, setCsvResult] = useState<{
    imported: number;
    skipped: number;
    errors: string[];
  } | null>(null);

  useEffect(() => {
    setFilterCondo(selectedCondoId);
    if (selectedCondoId) {
      setResCondoId(selectedCondoId);
      setCsvCondoId(selectedCondoId);
    }
  }, [selectedCondoId]);

  const loadResidents = () => {
    api
      .getResidents({ condominiumId: filterCondo, q: search })
      .then(setResidents)
      .catch(() => {});
  };

  useEffect(() => {
    const timer = setTimeout(loadResidents, 120);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCondo, search, condominiums]);

  const handleAddResident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createResident({
        condominium_id: resCondoId,
        name: resName,
        block: resBlock,
        unit: resUnit,
        whatsapp: resWhatsapp,
        notes: resNotes || null,
      });
      setResName('');
      setResBlock('');
      setResUnit('');
      setResWhatsapp('');
      setResNotes('');
      loadResidents();
      onDataChanged();
      onToast('Morador cadastrado com sucesso!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao cadastrar morador.');
    }
  };

  const handleDeleteResident = async (r: Resident) => {
    if (!confirm(`Excluir o morador ${r.name}?`)) return;
    await api.deleteResident(r.id);
    loadResidents();
    onDataChanged();
    onToast('Morador removido.');
  };

  const handleAddCondo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCondominium({
        name: condoName,
        address: condoAddress,
        city: condoCity,
        phone: condoPhone,
        winker_condo_id: condoWinkerId || null,
      });
      setCondoName('');
      setCondoAddress('');
      setCondoPhone('');
      setCondoWinkerId('');
      onDataChanged();
      onToast('Condomínio adicionado com sucesso!');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao criar condomínio.');
    }
  };

  const handleDeleteCondo = async (c: Condominium) => {
    if (
      !confirm(
        `Excluir o condomínio "${c.name}" e todos os seus moradores/encomendas?`,
      )
    ) {
      return;
    }
    await api.deleteCondominium(c.id);
    onDataChanged();
    onToast('Condomínio removido.');
  };

  const handleCsvFile = (file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file, 'UTF-8');
  };

  const handleImportCsv = async () => {
    try {
      const res = await api.importResidentsCsv(csvCondoId, csvText);
      setCsvResult(res);
      loadResidents();
      onDataChanged();
      onToast(`${res.imported} moradores importados com sucesso!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erro ao importar CSV.');
    }
  };

  const downloadSampleCsv = () => {
    const sample =
      'nome;bloco;unidade;whatsapp;email;observacao\nCarlos Silva;Bloco A;102;41999112233;carlos@email.com;Morador titular\nAna Paula Souza;Bloco B;208;41998223344;ana@email.com;Autoriza porteiro receber\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-moradores-tecnews.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSubTab('residents')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            subTab === 'residents'
              ? 'bg-emerald-500 text-slate-950'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Users className="h-4 w-4" />
          Moradores ({residents.length})
        </button>
        <button
          onClick={() => setSubTab('condos')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            subTab === 'condos'
              ? 'bg-emerald-500 text-slate-950'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Condomínios ({condominiums.length})
        </button>
        <button
          onClick={() => setSubTab('csv')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
            subTab === 'csv'
              ? 'bg-emerald-500 text-slate-950'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" />
          Importar Planilha CSV (Winker / Excel)
        </button>
      </div>

      {/* RESIDENTS TAB */}
      {subTab === 'residents' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Add Resident Form */}
          <form
            onSubmit={handleAddResident}
            className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-4 h-fit"
          >
            <div className="flex items-center gap-2 text-emerald-400">
              <UserPlus className="h-5 w-5" />
              <h3 className="font-semibold text-white">Novo Morador</h3>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Condomínio *</label>
              <select
                value={resCondoId}
                onChange={(e) => setResCondoId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {condominiums.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Nome Completo *</label>
              <input
                type="text"
                required
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder="Ex: Juliana Alves"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Bloco / Torre</label>
                <input
                  type="text"
                  value={resBlock}
                  onChange={(e) => setResBlock(e.target.value)}
                  placeholder="Bloco A"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Unidade / Apto *</label>
                <input
                  type="text"
                  required
                  value={resUnit}
                  onChange={(e) => setResUnit(e.target.value)}
                  placeholder="302"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">WhatsApp (com DDD) *</label>
              <input
                type="text"
                required
                value={resWhatsapp}
                onChange={(e) => setResWhatsapp(e.target.value)}
                placeholder="(41) 99999-8888"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Observação (opcional)</label>
              <input
                type="text"
                value={resNotes}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder="Autorizações, preferência de horário..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              Cadastrar Morador
            </button>
          </form>

          {/* Residents List */}
          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-8">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar moradores por nome, bloco, apto ou WhatsApp..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white"
                />
              </div>
              <select
                value={filterCondo ?? ''}
                onChange={(e) => setFilterCondo(e.target.value ? Number(e.target.value) : null)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Todos os Condomínios</option>
                {condominiums.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-slate-800/80 max-h-[520px] overflow-y-auto pr-1">
              {residents.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">{r.name}</span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-200">
                        {r.block} Apto {r.unit}
                      </span>
                      {r.winker_resident_id && (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          {r.winker_resident_id}
                        </span>
                      )}
                      {r.source === 'csv' && (
                        <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-300">
                          CSV
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-400">
                      <span>{r.condominium_name}</span>
                      <span className="font-mono text-emerald-400">
                        {formatPhoneBR(r.whatsapp)}
                      </span>
                      {r.notes && <span className="text-slate-500">· {r.notes}</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => void handleDeleteResident(r)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                    title="Remover morador"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CONDOMINIUMS TAB */}
      {subTab === 'condos' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleAddCondo}
            className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-4 h-fit"
          >
            <div className="flex items-center gap-2 text-emerald-400">
              <Building2 className="h-5 w-5" />
              <h3 className="font-semibold text-white">Novo Condomínio</h3>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Nome do Condomínio *</label>
              <input
                type="text"
                required
                value={condoName}
                onChange={(e) => setCondoName(e.target.value)}
                placeholder="Ex: Residencial Jardim Europa"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Endereço</label>
              <input
                type="text"
                value={condoAddress}
                onChange={(e) => setCondoAddress(e.target.value)}
                placeholder="Rua, número e bairro"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Cidade / UF</label>
                <input
                  type="text"
                  value={condoCity}
                  onChange={(e) => setCondoCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Telefone Portaria</label>
                <input
                  type="text"
                  value={condoPhone}
                  onChange={(e) => setCondoPhone(e.target.value)}
                  placeholder="(41) 3000-0000"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                ID no Winker (opcional — para futura sincronização)
              </label>
              <input
                type="text"
                value={condoWinkerId}
                onChange={(e) => setCondoWinkerId(e.target.value)}
                placeholder="Ex: WKR-CONDO-105"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-4 w-4" />
              Cadastrar Condomínio
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8 h-fit">
            {condominiums.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-white">{c.name}</h4>
                    <p className="mt-0.5 text-xs text-slate-400">{c.address || 'Sem endereço'}</p>
                    <p className="text-xs text-slate-500">
                      {c.city} {c.phone ? `· ${c.phone}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => void handleDeleteCondo(c)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
                    title="Excluir condomínio"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-800 pt-3 text-xs">
                  <span className="text-slate-300">
                    <strong>{c.resident_count ?? 0}</strong> moradores
                  </span>
                  <span className="text-sky-400">
                    <strong>{c.pending_packages ?? 0}</strong> aguardando
                  </span>
                  {c.winker_condo_id && (
                    <span className="ml-auto rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                      {c.winker_condo_id}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CSV IMPORT TAB */}
      {subTab === 'csv' && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold text-white">
                Importar Moradores por Planilha CSV (Exportação Winker / Excel)
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Enquanto a integração automática com a API do Winker não é liberada, você pode
                exportar a lista de moradores do condomínio em CSV e importar em segundos.
              </p>
            </div>
            <button
              type="button"
              onClick={downloadSampleCsv}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-700"
            >
              <Download className="h-4 w-4 text-emerald-400" />
              Baixar CSV Modelo
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Condomínio de Destino *
              </label>
              <select
                value={csvCondoId}
                onChange={(e) => setCsvCondoId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                {condominiums.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Carregar arquivo .CSV do computador
              </label>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={(e) => handleCsvFile(e.target.files?.[0])}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-500/20 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-emerald-300"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Conteúdo CSV (aceita separador ponto-e-vírgula ";" ou vírgula ",")
            </label>
            <textarea
              rows={7}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleImportCsv()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Importar Moradores Agora
          </button>

          {csvResult && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
              <strong>Resultado:</strong> {csvResult.imported} importado(s), {csvResult.skipped}{' '}
              ignorado(s).
              {csvResult.errors.length > 0 && (
                <ul className="mt-1.5 list-disc pl-4 text-amber-300">
                  {csvResult.errors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
