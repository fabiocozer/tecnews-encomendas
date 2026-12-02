import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Barcode,
  Camera,
  CheckCircle2,
  ImagePlus,
  MessageCircle,
  PackagePlus,
  Search,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';
import type {
  CarrierType,
  Condominium,
  LabelExtractionResult,
  PackageRecord,
  Resident,
  WhatsAppMessage,
} from '@shared/types';
import {
  api,
  carrierBadgeClasses,
  compressImageToBase64,
  formatPhoneBR,
} from '../lib/api';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';

const CARRIERS: CarrierType[] = [
  'Mercado Livre',
  'Shopee',
  'Amazon',
  'Correios',
  'Jadlog',
  'Loggi',
  'Magalu',
  'Shein',
  'Outro',
];

const PACKAGE_TYPES = [
  'Caixa Papelão',
  'Pacote Plástico',
  'Envelope Bolha',
  'Caixa Grande / Pesada',
  'Sacola / Delivery',
];

const STORAGE_LOCATIONS = [
  'Prateleira A1',
  'Prateleira A2',
  'Prateleira B1',
  'Armário 01',
  'Armário 04',
  'Gaveta Envelopes',
  'Piso / Grandes Volumes',
];

interface ReceivePackageViewProps {
  condominiums: Condominium[];
  selectedCondoId: number | null;
  geminiConfigured: boolean;
  onPackageCreated: (pkg: PackageRecord, msg: WhatsAppMessage | null) => void;
  onOpenPickup: (pkg: PackageRecord) => void;
  onNavigateSettings: () => void;
}

export function ReceivePackageView({
  condominiums,
  selectedCondoId,
  geminiConfigured,
  onPackageCreated,
  onOpenPickup,
  onNavigateSettings,
}: ReceivePackageViewProps) {
  const [condoId, setCondoId] = useState<number>(
    selectedCondoId || condominiums[0]?.id || 1,
  );
  const [residents, setResidents] = useState<Resident[]>([]);

  // Scanner & AI states
  const [barcode, setBarcode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [existingPackage, setExistingPackage] = useState<PackageRecord | null>(null);
  const [labelImage, setLabelImage] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [extraction, setExtraction] = useState<LabelExtractionResult | null>(null);

  // Form states
  const [carrier, setCarrier] = useState<string>('Mercado Livre');
  const [selectedResident, setSelectedResident] = useState<Resident | null>(null);
  const [residentSearch, setResidentSearch] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualBlock, setManualBlock] = useState('');
  const [manualUnit, setManualUnit] = useState('');
  const [manualWhatsapp, setManualWhatsapp] = useState('');
  const [packageType, setPackageType] = useState('Caixa Papelão');
  const [storageLocation, setStorageLocation] = useState('Prateleira A1');
  const [receivedBy, setReceivedBy] = useState('Operador Central Tecnews');
  const [notes, setNotes] = useState('');
  const [sendWhatsapp, setSendWhatsapp] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    pkg: PackageRecord;
    msg: WhatsAppMessage | null;
  } | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (selectedCondoId) setCondoId(selectedCondoId);
    else if (condominiums.length > 0 && !condominiums.some((c) => c.id === condoId)) {
      setCondoId(condominiums[0].id);
    }
  }, [selectedCondoId, condominiums, condoId]);

  useEffect(() => {
    if (!condoId) return;
    api
      .getResidents({ condominiumId: condoId })
      .then(setResidents)
      .catch(() => {});
  }, [condoId]);

  const filteredResidents = useMemo(() => {
    const q = residentSearch.trim().toLowerCase();
    if (!q) return residents.slice(0, 8);
    return residents
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.unit.toLowerCase().includes(q) ||
          r.block.toLowerCase().includes(q) ||
          r.whatsapp.includes(q),
      )
      .slice(0, 12);
  }, [residents, residentSearch]);

  const selectResident = (res: Resident) => {
    setSelectedResident(res);
    setManualName(res.name);
    setManualBlock(res.block);
    setManualUnit(res.unit);
    setManualWhatsapp(res.whatsapp);
  };

  const handleBarcodeLookup = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    setBarcode(clean);
    setExistingPackage(null);
    if (!clean) return;
    try {
      const info = await api.lookupBarcode(clean, condoId);
      if (info.carrier && info.carrier !== 'Outro') {
        setCarrier(info.carrier);
      }
      if (info.existingPackage) {
        setExistingPackage(info.existingPackage);
      }
    } catch {
      // ignore lookup error
    }
  };

  const applyExtraction = (res: LabelExtractionResult) => {
    setExtraction(res);
    if (res.trackingCode) {
      setBarcode(res.trackingCode);
      void handleBarcodeLookup(res.trackingCode);
    }
    if (res.carrier) setCarrier(res.carrier);

    if (res.matchedResidents.length > 0) {
      const best = res.matchedResidents[0];
      selectResident(best.resident);
    } else {
      setSelectedResident(null);
      if (res.recipientName) setManualName(res.recipientName);
      if (res.block) setManualBlock(res.block);
      if (res.unit) setManualUnit(res.unit);
    }
  };

  const handleImageSelected = async (file?: File | null) => {
    if (!file) return;
    setError(null);
    setAnalyzing(true);
    try {
      const base64 = await compressImageToBase64(file);
      setLabelImage(base64);
      const res = await api.analyzeLabel({
        condominium_id: condoId,
        imageBase64: base64,
        barcode: barcode || undefined,
      });
      applyExtraction(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar etiqueta.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDemoLabel = async (carrierPreset: CarrierType) => {
    setError(null);
    setAnalyzing(true);
    const sampleResident =
      residents[Math.floor(Math.random() * Math.max(residents.length, 1))];
    const randNum = Math.floor(10000000 + Math.random() * 89999999);
    const trackingByCarrier: Record<string, string> = {
      'Mercado Livre': `MLB44${randNum}`,
      Shopee: `BR26${randNum}78Z`,
      Amazon: `TBR${randNum}91`,
      Correios: `NL${String(randNum).slice(0, 9)}BR`,
    };
    const trackingCode = trackingByCarrier[carrierPreset] || `TRK${randNum}`;
    const targetName = sampleResident?.name || 'Fernanda Oliveira Lima';
    const targetBlock = sampleResident?.block || 'Bloco A';
    const targetUnit = sampleResident?.unit || '204';

    try {
      const res = await api.analyzeLabel({
        condominium_id: condoId,
        demoPreset: {
          carrier: carrierPreset,
          trackingCode,
          recipientName: targetName,
          block: targetBlock,
          unit: targetUnit,
          rawText: `${carrierPreset} | Destinatário: ${targetName} | ${targetBlock} Apto ${targetUnit}`,
        },
      });
      applyExtraction(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao simular etiqueta.');
    } finally {
      setAnalyzing(false);
    }
  };

  const resetForm = () => {
    setBarcode('');
    setExistingPackage(null);
    setLabelImage(null);
    setExtraction(null);
    setSelectedResident(null);
    setManualName('');
    setManualBlock('');
    setManualUnit('');
    setManualWhatsapp('');
    setResidentSearch('');
    setNotes('');
    setError(null);
    setTimeout(() => barcodeInputRef.current?.focus(), 80);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!barcode.trim()) {
      setError('Bipe ou informe o código de barras/rastreio da encomenda.');
      return;
    }
    if (!manualName.trim()) {
      setError('Selecione um morador cadastrado ou informe o nome do destinatário.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.createPackage({
        condominium_id: condoId,
        resident_id: selectedResident?.id || null,
        resident_name: manualName,
        resident_whatsapp: manualWhatsapp,
        block: manualBlock,
        unit: manualUnit,
        tracking_code: barcode,
        carrier,
        package_type: packageType,
        storage_location: storageLocation,
        label_image: labelImage,
        ocr_raw_json: extraction,
        received_by: receivedBy,
        notes,
        send_whatsapp: sendWhatsapp,
      });

      setLastResult({ pkg: created.package, msg: created.whatsappMessage });
      onPackageCreated(created.package, created.whatsappMessage);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar encomenda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Success banner with WhatsApp preview */}
      {lastResult && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
              <div>
                <h3 className="font-semibold text-white">
                  Encomenda registrada e morador notificado!
                </h3>
                <p className="mt-0.5 text-sm text-emerald-100/90">
                  <strong>{lastResult.pkg.resident_name}</strong> ({lastResult.pkg.block} Apto{' '}
                  {lastResult.pkg.unit}) · {lastResult.pkg.carrier} · Rastreio{' '}
                  <span className="font-mono">{lastResult.pkg.tracking_code}</span> ·{' '}
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono font-bold text-emerald-300">
                    PIN {lastResult.pkg.pickup_pin}
                  </span>
                </p>
                {lastResult.msg && (
                  <div className="mt-2.5 max-w-xl whitespace-pre-line rounded-xl border border-emerald-500/20 bg-slate-950/70 p-3 text-xs text-slate-200">
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp ({lastResult.msg.status === 'simulated' ? 'Simulador Ativo' : lastResult.msg.status}) →{' '}
                      {formatPhoneBR(lastResult.msg.recipient_phone)}
                    </div>
                    {lastResult.msg.body}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => setLastResult(null)}
              className="self-start rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
            >
              Fechar aviso
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Scanner + Gemini Label Photo */}
        <div className="space-y-4 lg:col-span-5">
          {/* Condo selector */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              1. Condomínio do Recebimento
            </label>
            <select
              value={condoId}
              onChange={(e) => {
                setCondoId(Number(e.target.value));
                setSelectedResident(null);
                setExtraction(null);
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-white focus:border-emerald-500 focus:outline-none"
            >
              {condominiums.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.resident_count ?? 0} moradores)
                </option>
              ))}
            </select>
          </div>

          {/* Barcode input (USB/Bluetooth + Camera) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="mb-2 flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Barcode className="h-4 w-4 text-emerald-400" />
                2. Código de Barras / QR (USB, Bluetooth ou Câmera)
              </label>
            </div>
            <div className="flex gap-2">
              <input
                ref={barcodeInputRef}
                type="text"
                autoFocus
                value={barcode}
                onChange={(e) => setBarcode(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleBarcodeLookup(barcode);
                  }
                }}
                onBlur={() => void handleBarcodeLookup(barcode)}
                placeholder="Bipe aqui com o leitor ou digite..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400"
                title="Ler código de barras com a câmera"
              >
                <Camera className="h-4 w-4" />
                <span className="hidden sm:inline">Câmera</span>
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Dica: leitores de código de barras USB/Bluetooth preenchem este campo e pressionam Enter automaticamente.
            </p>

            {/* Existing package alert (duplicate / fast pickup) */}
            {existingPackage && (
              <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="font-semibold text-amber-300">
                  Código já cadastrado na portaria!
                </div>
                <p className="mt-1">
                  Encomenda de <strong>{existingPackage.resident_name}</strong> ({existingPackage.block}{' '}
                  Apto {existingPackage.unit}) — Status:{' '}
                  <strong>
                    {existingPackage.status === 'awaiting_pickup'
                      ? 'Aguardando Retirada'
                      : 'Já Retirada'}
                  </strong>
                </p>
                {existingPackage.status === 'awaiting_pickup' && (
                  <button
                    type="button"
                    onClick={() => onOpenPickup(existingPackage)}
                    className="mt-2 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                  >
                    Dar Baixa na Retirada Agora
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Gemini Vision Label Reader */}
          <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/80 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-4 w-4" />
                3. Ler Etiqueta com Gemini IA
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  geminiConfigured
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {geminiConfigured ? 'Gemini Conectado' : 'Sem Chave API'}
              </span>
            </div>

            <p className="mb-3 text-xs text-slate-400">
              Fotografe a etiqueta da mercadoria para a IA ler automaticamente o{' '}
              <strong className="text-slate-200">nome do morador, bloco, apartamento e loja</strong>{' '}
              e cruzar com o cadastro do condomínio.
            </p>

            {/* Hidden camera & file inputs */}
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleImageSelected(e.target.files?.[0])}
            />
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleImageSelected(e.target.files?.[0])}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={analyzing}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-3 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                {analyzing ? 'Lendo IA...' : 'Fotografar Etiqueta'}
              </button>
              <button
                type="button"
                disabled={analyzing}
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-3 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4 text-emerald-400" />
                Enviar Foto
              </button>
            </div>

            {!geminiConfigured && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <span>Configure sua chave Gemini para ler fotos reais de etiquetas.</span>
                <button
                  type="button"
                  onClick={onNavigateSettings}
                  className="shrink-0 font-semibold text-amber-300 underline"
                >
                  Configurar
                </button>
              </div>
            )}

            {/* Demo label simulation buttons */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Wand2 className="h-3.5 w-3.5 text-sky-400" />
                Testar leitura automática sem caixa física (simulação de etiqueta):
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {(['Mercado Livre', 'Shopee', 'Amazon', 'Correios'] as CarrierType[]).map(
                  (preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={analyzing}
                      onClick={() => void handleDemoLabel(preset)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition hover:brightness-125 ${carrierBadgeClasses(preset)}`}
                    >
                      {preset}
                    </button>
                  ),
                )}
              </div>
            </div>

            {/* Preview of uploaded label image */}
            {labelImage && (
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                <img
                  src={labelImage}
                  alt="Foto da etiqueta"
                  className="max-h-44 w-full object-contain"
                />
              </div>
            )}

            {/* Extraction output */}
            {extraction && (
              <div className="mt-3 rounded-xl border border-slate-700 bg-slate-950/90 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-300">
                    Resultado da Leitura ({extraction.source === 'gemini' ? 'Gemini IA' : extraction.source === 'demo' ? 'Simulação' : 'Código de Barras'})
                  </span>
                  {extraction.confidence > 0 && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {extraction.confidence}% confiança
                    </span>
                  )}
                </div>
                {extraction.warning && (
                  <p className="mt-1.5 text-amber-300">{extraction.warning}</p>
                )}
                {(extraction.recipientName || extraction.unit) && (
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-slate-300">
                    <div>
                      <span className="text-slate-500">Destinatário:</span>{' '}
                      <strong>{extraction.recipientName || '-'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Unidade:</span>{' '}
                      <strong>
                        {extraction.block} {extraction.unit || '-'}
                      </strong>
                    </div>
                  </div>
                )}
                {extraction.matchedResidents.length > 0 && (
                  <div className="mt-2.5 border-t border-slate-800 pt-2">
                    <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                      Moradores compatíveis encontrados no cadastro:
                    </div>
                    <div className="space-y-1.5">
                      {extraction.matchedResidents.map((m) => {
                        const isSelected = selectedResident?.id === m.resident.id;
                        return (
                          <button
                            key={m.resident.id}
                            type="button"
                            onClick={() => selectResident(m.resident)}
                            className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-left transition ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-500/15 text-white'
                                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            <div>
                              <div className="font-semibold">{m.resident.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {m.resident.block} Apto {m.resident.unit} ·{' '}
                                {m.reasons.join(' · ')}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                              {m.score}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Resident Selection & Confirm Package */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-7"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <PackagePlus className="h-5 w-5 text-emerald-400" />
              <h3 className="font-semibold text-white">4. Dados da Entrega & Destinatário</h3>
            </div>
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-slate-400 hover:text-white"
            >
              Limpar tudo
            </button>
          </div>

          {/* Quick Resident Picker */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Buscar Morador no Cadastro ({residents.length} cadastrados neste condomínio)
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={residentSearch}
                onChange={(e) => setResidentSearch(e.target.value)}
                placeholder="Digite nome, apartamento ou bloco (ex: 204, Fernanda, Bloco B)..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="mt-2 grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredResidents.map((res) => {
                const active = selectedResident?.id === res.id;
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => selectResident(res)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{res.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {res.block} · Apto {res.unit}
                      </div>
                    </div>
                    {active && <UserCheck className="h-4 w-4 shrink-0 text-emerald-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recipient Details (auto-filled when resident selected, editable if visitor/new) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Nome do Destinatário *
              </label>
              <input
                type="text"
                required
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="Nome completo"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-300">Bloco / Torre</label>
              <input
                type="text"
                value={manualBlock}
                onChange={(e) => setManualBlock(e.target.value)}
                placeholder="Bloco A"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Unidade / Apto *
              </label>
              <input
                type="text"
                required
                value={manualUnit}
                onChange={(e) => setManualUnit(e.target.value)}
                placeholder="204"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                WhatsApp do Morador
              </label>
              <input
                type="text"
                value={manualWhatsapp}
                onChange={(e) => setManualWhatsapp(e.target.value)}
                placeholder="(41) 99999-0000"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Loja / Transportadora
              </label>
              <select
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {CARRIERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Tipo de Volume
              </label>
              <select
                value={packageType}
                onChange={(e) => setPackageType(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {PACKAGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Local Guardado
              </label>
              <select
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {STORAGE_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Recebido por (Porteiro)
              </label>
              <input
                type="text"
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Observações (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Caixa avariada na lateral, frágil, pedido com 2 volumes..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* WhatsApp auto-notify toggle */}
          <label className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={sendWhatsapp}
              onChange={(e) => setSendWhatsapp(e.target.checked)}
              className="h-5 w-5 accent-emerald-500"
            />
            <div className="text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <MessageCircle className="h-4 w-4" />
                Avisar morador automaticamente no WhatsApp ao salvar
              </div>
              <p className="mt-0.5 text-slate-300">
                Envia o nome da loja, rastreio, prateleira e um PIN de 4 dígitos exclusivo para retirada segura.
              </p>
            </div>
          </label>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <CheckCircle2 className="h-5 w-5" />
            {submitting
              ? 'Registrando e disparando WhatsApp...'
              : 'Registrar Entrega e Notificar Morador'}
          </button>
        </form>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => void handleBarcodeLookup(code)}
      />
    </div>
  );
}
