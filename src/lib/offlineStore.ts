import type {
  AppSettings,
  CarrierType,
  Condominium,
  DashboardSummary,
  LabelExtractionResult,
  PackageRecord,
  Resident,
  WhatsAppMessage,
} from '@shared/types';

const STORE_KEY = 'tecnews_offline_store_v1';

interface OfflineState {
  nextId: number;
  condominiums: Condominium[];
  residents: Resident[];
  packages: PackageRecord[];
  messages: WhatsAppMessage[];
  settings: AppSettings;
}

function sqlNow(offsetHours = 0): string {
  const d = new Date(Date.now() - offsetHours * 3600000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function detectCarrier(code: string): CarrierType {
  const clean = code.trim().toUpperCase();
  if (/^(MLB|MEL)\d+/i.test(clean)) return 'Mercado Livre';
  if (/^BR\d{10,16}[A-Z]?$/i.test(clean) || /^SPX/i.test(clean)) return 'Shopee';
  if (/^(TBR|TBA|AMZ|AZ)[A-Z0-9]{6,}$/i.test(clean)) return 'Amazon';
  if (/^[A-Z]{2}\d{9}BR$/i.test(clean)) return 'Correios';
  if (/^(JAD|181)\d{8,}$/i.test(clean)) return 'Jadlog';
  if (/^(LGG|LOG)\d+/i.test(clean)) return 'Loggi';
  return 'Outro';
}

function createInitialState(): OfflineState {
  const condos: Condominium[] = [
    {
      id: 1,
      name: 'Residencial Parque das Flores',
      address: 'Av. das Palmeiras, 1420 — Centro',
      city: 'Curitiba - PR',
      phone: '(41) 3022-4100',
      winker_condo_id: 'WKR-CONDO-101',
      active: 1,
      created_at: sqlNow(720),
    },
    {
      id: 2,
      name: 'Edifício Solaris Tower',
      address: 'Rua Augusto Stresser, 890 — Juvevê',
      city: 'Curitiba - PR',
      phone: '(41) 3022-4105',
      winker_condo_id: 'WKR-CONDO-102',
      active: 1,
      created_at: sqlNow(720),
    },
    {
      id: 3,
      name: 'Condomínio Vista Verde',
      address: 'Rua das Araucárias, 455 — Água Verde',
      city: 'Curitiba - PR',
      phone: '(41) 3022-4112',
      winker_condo_id: 'WKR-CONDO-103',
      active: 1,
      created_at: sqlNow(720),
    },
    {
      id: 4,
      name: 'Torre Atlântica Business & Home',
      address: 'Av. Sete de Setembro, 3210 — Batel',
      city: 'Curitiba - PR',
      phone: '(41) 3022-4120',
      winker_condo_id: 'WKR-CONDO-104',
      active: 1,
      created_at: sqlNow(720),
    },
  ];

  const residents: Resident[] = [
    { id: 101, condominium_id: 1, condominium_name: condos[0].name, name: 'Carlos Eduardo Mendes', block: 'Bloco A', unit: '101', whatsapp: '5541998123401', email: 'carlos@email.com', notes: 'Autoriza esposa Mariana retirar', winker_resident_id: 'WKR-RES-1001', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 102, condominium_id: 1, condominium_name: condos[0].name, name: 'Fernanda Oliveira Lima', block: 'Bloco A', unit: '204', whatsapp: '5541997345512', email: 'fernanda@email.com', notes: 'Recebe muitas entregas Shopee', winker_resident_id: 'WKR-RES-1003', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 103, condominium_id: 1, condominium_name: condos[0].name, name: 'Rafael Augusto Pereira', block: 'Bloco A', unit: '302', whatsapp: '5541996112233', email: 'rafael@email.com', notes: null, winker_resident_id: 'WKR-RES-1004', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 104, condominium_id: 1, condominium_name: condos[0].name, name: 'Roberto Henrique Souza', block: 'Bloco B', unit: '408', whatsapp: '5541991237788', email: 'roberto@email.com', notes: 'Prefere retirar após 18h', winker_resident_id: 'WKR-RES-1006', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 105, condominium_id: 1, condominium_name: condos[0].name, name: 'Lucas Vinícius Martins', block: 'Bloco C', unit: '603', whatsapp: '5541992991144', email: 'lucas@email.com', notes: 'Pedidos Mercado Livre', winker_resident_id: 'WKR-RES-1008', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 106, condominium_id: 2, condominium_name: condos[1].name, name: 'Amanda Ribeiro Santos', block: 'Torre Única', unit: '1102', whatsapp: '5541998776655', email: 'amanda@email.com', notes: null, winker_resident_id: 'WKR-RES-2001', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 107, condominium_id: 2, condominium_name: condos[1].name, name: 'Camila Nogueira Dias', block: 'Torre Única', unit: '1501', whatsapp: '5541996554433', email: 'camila@email.com', notes: 'Cobertura', winker_resident_id: 'WKR-RES-2003', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 108, condominium_id: 3, condominium_name: condos[2].name, name: 'Larissa Fernandes Teixeira', block: 'Bloco 1', unit: '24', whatsapp: '5541997020304', email: 'larissa@email.com', notes: null, winker_resident_id: 'WKR-RES-3002', source: 'local', active: 1, created_at: sqlNow(500) },
    { id: 109, condominium_id: 4, condominium_name: condos[3].name, name: 'Dr. Paulo Sérgio Azevedo', block: 'Torre A', unit: '901', whatsapp: '5541998811223', email: 'paulo@email.com', notes: 'Secretária pode retirar', winker_resident_id: 'WKR-RES-4001', source: 'local', active: 1, created_at: sqlNow(500) },
  ];

  const packages: PackageRecord[] = [
    {
      id: 201,
      condominium_id: 1,
      condominium_name: condos[0].name,
      resident_id: 102,
      resident_name: 'Fernanda Oliveira Lima',
      resident_whatsapp: '5541997345512',
      block: 'Bloco A',
      unit: '204',
      tracking_code: 'BR264891204578Z',
      carrier: 'Shopee',
      package_type: 'Pacote Plástico',
      status: 'awaiting_pickup',
      pickup_pin: '4821',
      storage_location: 'Prateleira A2',
      label_image: null,
      ocr_raw_json: null,
      received_by: 'Central Tecnews',
      received_at: sqlNow(2),
      picked_up_at: null,
      picked_up_by: null,
      picked_up_doc: null,
      pickup_signature: null,
      whatsapp_notified: 1,
      reminder_count: 0,
      last_reminder_at: null,
      notes: 'Pacote Shopee Xpress',
    },
    {
      id: 202,
      condominium_id: 1,
      condominium_name: condos[0].name,
      resident_id: 104,
      resident_name: 'Roberto Henrique Souza',
      resident_whatsapp: '5541991237788',
      block: 'Bloco B',
      unit: '408',
      tracking_code: 'TBR99018273645',
      carrier: 'Amazon',
      package_type: 'Caixa Grande',
      status: 'awaiting_pickup',
      pickup_pin: '1954',
      storage_location: 'Piso / Grandes Volumes',
      label_image: null,
      ocr_raw_json: null,
      received_by: 'Central Tecnews',
      received_at: sqlNow(62),
      picked_up_at: null,
      picked_up_by: null,
      picked_up_doc: null,
      pickup_signature: null,
      whatsapp_notified: 1,
      reminder_count: 1,
      last_reminder_at: sqlNow(12),
      notes: 'Amazon Prime — caixa pesada',
    },
    {
      id: 203,
      condominium_id: 2,
      condominium_name: condos[1].name,
      resident_id: 106,
      resident_name: 'Amanda Ribeiro Santos',
      resident_whatsapp: '5541998776655',
      block: 'Torre Única',
      unit: '1102',
      tracking_code: 'MLB44900112233',
      carrier: 'Mercado Livre',
      package_type: 'Envelope Bolha',
      status: 'awaiting_pickup',
      pickup_pin: '6208',
      storage_location: 'Gaveta Envelopes',
      label_image: null,
      ocr_raw_json: null,
      received_by: 'Central Tecnews',
      received_at: sqlNow(1),
      picked_up_at: null,
      picked_up_by: null,
      picked_up_doc: null,
      pickup_signature: null,
      whatsapp_notified: 1,
      reminder_count: 0,
      last_reminder_at: null,
      notes: null,
    },
  ];

  const messages: WhatsAppMessage[] = [
    {
      id: 301,
      package_id: 201,
      condominium_id: 1,
      condominium_name: condos[0].name,
      resident_id: 102,
      resident_name: 'Fernanda Oliveira Lima',
      recipient_phone: '5541997345512',
      message_type: 'arrival',
      provider: 'simulator',
      body: '📦 *Tecnews Portaria Virtual — Residencial Parque das Flores*\n\nOlá, *Fernanda Oliveira Lima* (Bloco A - Apto 204)!\nSua encomenda da *Shopee* chegou na portaria.\n\n• *Rastreio:* BR264891204578Z\n• *Local guardado:* Prateleira A2\n• *Código PIN para retirada:* *4821*',
      status: 'simulated',
      error_detail: null,
      created_at: sqlNow(2),
    },
  ];

  const settings: AppSettings = {
    companyName: 'Tecnews Portaria Virtual',
    geminiApiKey: '',
    geminiApiKeyConfigured: false,
    geminiModel: 'gemini-2.5-flash',
    whatsappProvider: 'simulator',
    metaAccessToken: '',
    metaPhoneNumberId: '',
    evolutionApiUrl: '',
    evolutionApiKey: '',
    evolutionInstance: '',
    zapiInstanceId: '',
    zapiToken: '',
    zapiClientToken: '',
    overdueHours: 48,
    arrivalTemplate:
      '📦 *{{empresa}} — {{condominio}}*\n\nOlá, *{{morador}}* ({{unidade}})!\nSua encomenda da *{{transportadora}}* chegou na portaria.\n\n• *Rastreio:* {{rastreio}}\n• *Local guardado:* {{local}}\n• *Código PIN para retirada:* *{{pin}}*',
    reminderTemplate:
      '⏰ *Lembrete — {{empresa}} ({{condominio}})*\n\nOlá, *{{morador}}* ({{unidade}}). Sua encomenda da *{{transportadora}}* aguarda retirada há mais de {{horas}}h.\n\n• *PIN:* *{{pin}}*',
    pickupTemplate:
      '✅ *Comprovante de Retirada — {{empresa}}*\n\nOlá, *{{morador}}* ({{unidade}})!\nRetirada confirmada por *{{retirado_por}}* em {{data_hora}}.',
    winkerEnabled: false,
    winkerApiUrl: 'https://api.winker.com.br/v1',
    winkerApiToken: '',
    winkerLastSync: null,
  };

  return { nextId: 500, condominiums: condos, residents, packages, messages, settings };
}

function loadState(): OfflineState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as OfflineState;
  } catch {
    // ignore corrupted localStorage
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: OfflineState): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function hoursBetween(sqlDate: string): number {
  const d = new Date(sqlDate.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return 0;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 3600000));
}

export const offlineApi = {
  getCondominiums(): Condominium[] {
    const s = loadState();
    return s.condominiums.map((c) => ({
      ...c,
      resident_count: s.residents.filter((r) => r.condominium_id === c.id).length,
      pending_packages: s.packages.filter(
        (p) => p.condominium_id === c.id && p.status === 'awaiting_pickup',
      ).length,
      overdue_packages: s.packages.filter(
        (p) =>
          p.condominium_id === c.id &&
          p.status === 'awaiting_pickup' &&
          hoursBetween(p.received_at) >= s.settings.overdueHours,
      ).length,
    }));
  },

  createCondominium(payload: Partial<Condominium>): Condominium {
    const s = loadState();
    const item: Condominium = {
      id: ++s.nextId,
      name: (payload.name || 'Novo Condomínio').trim(),
      address: payload.address || '',
      city: payload.city || '',
      phone: payload.phone || '',
      winker_condo_id: payload.winker_condo_id || null,
      active: 1,
      created_at: sqlNow(),
    };
    s.condominiums.push(item);
    saveState(s);
    return item;
  },

  deleteCondominium(id: number): { ok: boolean } {
    const s = loadState();
    s.condominiums = s.condominiums.filter((c) => c.id !== id);
    s.residents = s.residents.filter((r) => r.condominium_id !== id);
    s.packages = s.packages.filter((p) => p.condominium_id !== id);
    saveState(s);
    return { ok: true };
  },

  getDashboard(condoId?: number | null): DashboardSummary {
    const s = loadState();
    const pkgs = condoId
      ? s.packages.filter((p) => p.condominium_id === condoId)
      : s.packages;
    const todayPrefix = sqlNow().slice(0, 10);
    const awaiting = pkgs.filter((p) => p.status === 'awaiting_pickup');
    const overdue = awaiting.filter(
      (p) => hoursBetween(p.received_at) >= s.settings.overdueHours,
    );

    const carrierMap = new Map<string, number>();
    for (const p of awaiting) {
      carrierMap.set(p.carrier, (carrierMap.get(p.carrier) || 0) + 1);
    }

    return {
      awaitingPickup: awaiting.length,
      receivedToday: pkgs.filter((p) => p.received_at.startsWith(todayPrefix)).length,
      overdueCount: overdue.length,
      pickedUpMonth: pkgs.filter((p) => p.status === 'picked_up').length,
      whatsappSentToday: s.messages.filter((m) => m.created_at.startsWith(todayPrefix)).length,
      totalCondominiums: s.condominiums.length,
      totalResidents: condoId
        ? s.residents.filter((r) => r.condominium_id === condoId).length
        : s.residents.length,
      overdueHoursThreshold: s.settings.overdueHours,
      byCarrier: Array.from(carrierMap.entries()).map(([carrier, count]) => ({
        carrier,
        count,
      })),
      byCondominium: s.condominiums.map((c) => {
        const cp = s.packages.filter((p) => p.condominium_id === c.id);
        const ca = cp.filter((p) => p.status === 'awaiting_pickup');
        return {
          id: c.id,
          name: c.name,
          awaiting: ca.length,
          overdue: ca.filter((p) => hoursBetween(p.received_at) >= s.settings.overdueHours)
            .length,
          receivedToday: cp.filter((p) => p.received_at.startsWith(todayPrefix)).length,
          residents: s.residents.filter((r) => r.condominium_id === c.id).length,
        };
      }),
      overduePackages: overdue,
      recentPackages: [...pkgs].sort((a, b) => b.received_at.localeCompare(a.received_at)).slice(0, 8),
    };
  },

  getResidents(params?: { condominiumId?: number | null; q?: string }): Resident[] {
    const s = loadState();
    let list = s.residents;
    if (params?.condominiumId) {
      list = list.filter((r) => r.condominium_id === params.condominiumId);
    }
    if (params?.q?.trim()) {
      const q = params.q.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.unit.toLowerCase().includes(q) ||
          r.block.toLowerCase().includes(q) ||
          r.whatsapp.includes(q),
      );
    }
    return list;
  },

  createResident(payload: Partial<Resident>): Resident {
    const s = loadState();
    const condo = s.condominiums.find((c) => c.id === Number(payload.condominium_id));
    const item: Resident = {
      id: ++s.nextId,
      condominium_id: Number(payload.condominium_id || s.condominiums[0]?.id || 1),
      condominium_name: condo?.name || '',
      name: (payload.name || '').trim(),
      block: (payload.block || '').trim(),
      unit: (payload.unit || '').trim(),
      whatsapp: (payload.whatsapp || '').replace(/\D/g, ''),
      email: payload.email || null,
      notes: payload.notes || null,
      winker_resident_id: payload.winker_resident_id || null,
      source: 'local',
      active: 1,
      created_at: sqlNow(),
    };
    s.residents.push(item);
    saveState(s);
    return item;
  },

  deleteResident(id: number): { ok: boolean } {
    const s = loadState();
    s.residents = s.residents.filter((r) => r.id !== id);
    saveState(s);
    return { ok: true };
  },

  importResidentsCsv(
    condominium_id: number,
    csv: string,
  ): { imported: number; skipped: number; errors: string[] } {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return { imported: 0, skipped: 0, errors: ['CSV vazio.'] };
    const sep = lines[0].includes(';') ? ';' : ',';
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(sep).map((c) => c.trim());
      if (!cols[0] || !cols[2]) continue;
      this.createResident({
        condominium_id,
        name: cols[0],
        block: cols[1] || '',
        unit: cols[2],
        whatsapp: cols[3] || '',
        email: cols[4] || null,
        notes: cols[5] || null,
      });
      imported++;
    }
    return { imported, skipped: lines.length - 1 - imported, errors: [] };
  },

  getPackages(params?: {
    condominiumId?: number | null;
    status?: string;
    carrier?: string;
    q?: string;
  }): PackageRecord[] {
    const s = loadState();
    let list = [...s.packages];
    if (params?.condominiumId) {
      list = list.filter((p) => p.condominium_id === params.condominiumId);
    }
    if (params?.status === 'overdue') {
      list = list.filter(
        (p) =>
          p.status === 'awaiting_pickup' &&
          hoursBetween(p.received_at) >= s.settings.overdueHours,
      );
    } else if (params?.status && params.status !== 'all') {
      list = list.filter((p) => p.status === params.status);
    }
    if (params?.carrier && params.carrier !== 'all') {
      list = list.filter((p) => p.carrier === params.carrier);
    }
    if (params?.q?.trim()) {
      const q = params.q.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.resident_name.toLowerCase().includes(q) ||
          p.tracking_code.toLowerCase().includes(q) ||
          p.unit.toLowerCase().includes(q) ||
          p.pickup_pin.includes(q),
      );
    }
    return list.sort((a, b) => b.received_at.localeCompare(a.received_at));
  },

  createPackage(payload: Record<string, unknown>): {
    package: PackageRecord;
    whatsappMessage: WhatsAppMessage | null;
  } {
    const s = loadState();
    const condoId = Number(payload.condominium_id || 1);
    const condo = s.condominiums.find((c) => c.id === condoId);
    const pin = String(Math.floor(1000 + Math.random() * 9000));
    const tracking = String(payload.tracking_code || '').trim().toUpperCase();
    const carrier =
      payload.carrier && payload.carrier !== 'Outro'
        ? String(payload.carrier)
        : detectCarrier(tracking);

    const pkg: PackageRecord = {
      id: ++s.nextId,
      condominium_id: condoId,
      condominium_name: condo?.name || '',
      resident_id: payload.resident_id ? Number(payload.resident_id) : null,
      resident_name: String(payload.resident_name || ''),
      resident_whatsapp: String(payload.resident_whatsapp || ''),
      block: String(payload.block || ''),
      unit: String(payload.unit || ''),
      tracking_code: tracking,
      carrier,
      package_type: String(payload.package_type || 'Caixa / Pacote'),
      status: 'awaiting_pickup',
      pickup_pin: pin,
      storage_location: String(payload.storage_location || 'Prateleira A1'),
      label_image: (payload.label_image as string | null) || null,
      ocr_raw_json: null,
      received_by: String(payload.received_by || 'Porteiro Android'),
      received_at: sqlNow(),
      picked_up_at: null,
      picked_up_by: null,
      picked_up_doc: null,
      pickup_signature: null,
      whatsapp_notified: payload.send_whatsapp ? 1 : 0,
      reminder_count: 0,
      last_reminder_at: null,
      notes: payload.notes ? String(payload.notes) : null,
    };
    s.packages.unshift(pkg);

    let msg: WhatsAppMessage | null = null;
    if (payload.send_whatsapp && pkg.resident_whatsapp) {
      msg = {
        id: ++s.nextId,
        package_id: pkg.id,
        condominium_id: condoId,
        condominium_name: condo?.name || '',
        resident_id: pkg.resident_id,
        resident_name: pkg.resident_name,
        recipient_phone: pkg.resident_whatsapp,
        message_type: 'arrival',
        provider: 'simulator',
        body: `📦 *${s.settings.companyName} — ${condo?.name || ''}*\n\nOlá, *${pkg.resident_name}* (${pkg.block} Apto ${pkg.unit})!\nSua encomenda da *${pkg.carrier}* chegou na portaria.\n\n• *Rastreio:* ${pkg.tracking_code}\n• *Local:* ${pkg.storage_location}\n• *PIN para retirada:* *${pin}*`,
        status: 'simulated',
        error_detail: null,
        created_at: sqlNow(),
      };
      s.messages.unshift(msg);
    }

    saveState(s);
    return { package: pkg, whatsappMessage: msg };
  },

  pickupPackage(
    id: number,
    payload: Record<string, unknown>,
  ): { package: PackageRecord; whatsappMessage: WhatsAppMessage | null } {
    const s = loadState();
    const pkg = s.packages.find((p) => p.id === id);
    if (!pkg) throw new Error('Encomenda não encontrada.');
    const skip = Boolean(payload.skip_pin_check);
    const pin = String(payload.pin || '').trim();
    if (!skip && pin && pin !== pkg.pickup_pin) {
      throw new Error(`PIN inválido! Esperado: ${pkg.pickup_pin}.`);
    }
    pkg.status = 'picked_up';
    pkg.picked_up_at = sqlNow();
    pkg.picked_up_by = String(payload.picked_up_by || pkg.resident_name);
    pkg.picked_up_doc = payload.picked_up_doc ? String(payload.picked_up_doc) : null;
    pkg.pickup_signature = (payload.pickup_signature as string | null) || null;

    let msg: WhatsAppMessage | null = null;
    if (payload.send_whatsapp_receipt && pkg.resident_whatsapp) {
      msg = {
        id: ++s.nextId,
        package_id: pkg.id,
        condominium_id: pkg.condominium_id,
        condominium_name: pkg.condominium_name,
        resident_id: pkg.resident_id,
        resident_name: pkg.resident_name,
        recipient_phone: pkg.resident_whatsapp,
        message_type: 'pickup_receipt',
        provider: 'simulator',
        body: `✅ *Comprovante de Retirada — ${s.settings.companyName}*\n\nOlá, *${pkg.resident_name}*!\nRetirada confirmada por *${pkg.picked_up_by}* em ${new Date().toLocaleString('pt-BR')}.`,
        status: 'simulated',
        error_detail: null,
        created_at: sqlNow(),
      };
      s.messages.unshift(msg);
    }
    saveState(s);
    return { package: pkg, whatsappMessage: msg };
  },

  remindPackage(id: number): { ok: boolean; whatsappMessage: WhatsAppMessage } {
    const s = loadState();
    const pkg = s.packages.find((p) => p.id === id);
    if (!pkg) throw new Error('Encomenda não encontrada.');
    pkg.reminder_count += 1;
    pkg.last_reminder_at = sqlNow();
    const msg: WhatsAppMessage = {
      id: ++s.nextId,
      package_id: pkg.id,
      condominium_id: pkg.condominium_id,
      condominium_name: pkg.condominium_name,
      resident_id: pkg.resident_id,
      resident_name: pkg.resident_name,
      recipient_phone: pkg.resident_whatsapp || '',
      message_type: 'reminder',
      provider: 'simulator',
      body: `⏰ *Lembrete — ${s.settings.companyName}*\n\nOlá, *${pkg.resident_name}* (${pkg.block} Apto ${pkg.unit}). Sua encomenda da *${pkg.carrier}* aguarda retirada.\n\n• *PIN:* *${pkg.pickup_pin}*`,
      status: 'simulated',
      error_detail: null,
      created_at: sqlNow(),
    };
    s.messages.unshift(msg);
    saveState(s);
    return { ok: true, whatsappMessage: msg };
  },

  deletePackage(id: number): { ok: boolean } {
    const s = loadState();
    s.packages = s.packages.filter((p) => p.id !== id);
    saveState(s);
    return { ok: true };
  },

  lookupBarcode(code: string, condoId?: number | null) {
    const s = loadState();
    const clean = code.trim().toUpperCase();
    const existing =
      s.packages.find(
        (p) =>
          (!condoId || p.condominium_id === condoId) &&
          (p.tracking_code.toUpperCase() === clean || p.pickup_pin === clean),
      ) || null;
    return { code: clean, carrier: detectCarrier(clean), existingPackage: existing };
  },

  analyzeLabel(payload: {
    condominium_id?: number | null;
    barcode?: string;
    demoPreset?: Record<string, string>;
  }): LabelExtractionResult {
    const s = loadState();
    const residents = payload.condominium_id
      ? s.residents.filter((r) => r.condominium_id === payload.condominium_id)
      : s.residents;
    if (payload.demoPreset) {
      const targetUnit = (payload.demoPreset.unit || '').toLowerCase();
      const targetName = (payload.demoPreset.recipientName || '').toLowerCase();
      const matched = residents
        .filter(
          (r) =>
            (targetUnit && r.unit.toLowerCase() === targetUnit) ||
            (targetName && r.name.toLowerCase().includes(targetName.split(' ')[0])),
        )
        .slice(0, 3)
        .map((resident) => ({
          resident,
          score: 97,
          reasons: ['Unidade compatível', 'Nome compatível'],
        }));
      return {
        source: 'demo',
        carrier: (payload.demoPreset.carrier as CarrierType) || 'Mercado Livre',
        trackingCode: payload.demoPreset.trackingCode || '',
        recipientName: payload.demoPreset.recipientName || '',
        block: payload.demoPreset.block || '',
        unit: payload.demoPreset.unit || '',
        rawText: payload.demoPreset.rawText || '',
        confidence: 96,
        notes: 'Leitura simulada no Modo Offline do celular.',
        matchedResidents: matched,
      };
    }

    return {
      source: 'barcode_only',
      carrier: detectCarrier(payload.barcode || ''),
      trackingCode: (payload.barcode || '').toUpperCase(),
      recipientName: '',
      block: '',
      unit: '',
      rawText: '',
      confidence: 0,
      notes: 'Conecte o app ao servidor Tecnews (botão Servidor no topo) para usar o Gemini IA nas fotos.',
      warning:
        'Você está no Modo Demonstração Offline no celular. Para analisar fotos reais com Google Gemini IA, conecte o app ao servidor da central no botão "Servidor".',
      matchedResidents: [],
    };
  },

  getWhatsAppMessages(condoId?: number | null): WhatsAppMessage[] {
    const s = loadState();
    return condoId ? s.messages.filter((m) => m.condominium_id === condoId) : s.messages;
  },

  sendTestWhatsApp(phone: string, residentName = 'Morador Teste'): WhatsAppMessage {
    const s = loadState();
    const msg: WhatsAppMessage = {
      id: ++s.nextId,
      package_id: null,
      condominium_id: null,
      resident_id: null,
      resident_name: residentName,
      recipient_phone: phone.replace(/\D/g, ''),
      message_type: 'test',
      provider: 'simulator',
      body: `🔔 *Teste Local — ${s.settings.companyName}*\n\nSimulador ativo no aplicativo Android!`,
      status: 'simulated',
      error_detail: null,
      created_at: sqlNow(),
    };
    s.messages.unshift(msg);
    saveState(s);
    return msg;
  },

  getSettings(): AppSettings {
    return loadState().settings;
  },

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const s = loadState();
    s.settings = {
      ...s.settings,
      ...partial,
      geminiApiKeyConfigured: Boolean((partial.geminiApiKey ?? s.settings.geminiApiKey)?.trim()),
    };
    saveState(s);
    return s.settings;
  },
};
