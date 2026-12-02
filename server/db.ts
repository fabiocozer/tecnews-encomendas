import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings } from '../shared/types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'tecnews-encomendas.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: 'Tecnews Portaria Virtual',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  whatsappProvider: (process.env.WHATSAPP_PROVIDER as AppSettings['whatsappProvider']) || 'simulator',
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
    '📦 *{{empresa}} — {{condominio}}*\n\nOlá, *{{morador}}* ({{unidade}})!\nSua encomenda da *{{transportadora}}* chegou na portaria.\n\n• *Rastreio:* {{rastreio}}\n• *Local guardado:* {{local}}\n• *Código PIN para retirada:* *{{pin}}*\n\nInforme o código *{{pin}}* na portaria ao retirar. Qualquer dúvida, estamos à disposição!',
  reminderTemplate:
    '⏰ *Lembrete — {{empresa}} ({{condominio}})*\n\nOlá, *{{morador}}* ({{unidade}}). Sua encomenda da *{{transportadora}}* (rastreio {{rastreio}}) aguarda retirada na portaria há mais de {{horas}}h.\n\n• *Código PIN para retirada:* *{{pin}}*\n• *Local:* {{local}}\n\nPor favor, retire assim que possível.',
  pickupTemplate:
    '✅ *Comprovante de Retirada — {{empresa}}*\n\nOlá, *{{morador}}* ({{unidade}})!\nConfirmamos a retirada da sua encomenda da *{{transportadora}}* (rastreio {{rastreio}}).\n\n• *Retirado por:* {{retirado_por}}\n• *Data/Hora:* {{data_hora}}\n\nObrigado por utilizar a portaria virtual {{empresa}}.',
  winkerEnabled: false,
  winkerApiUrl: 'https://api.winker.com.br/v1',
  winkerApiToken: '',
  winkerLastSync: null,
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS condominiums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      winker_condo_id TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS residents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      condominium_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      block TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL,
      whatsapp TEXT NOT NULL,
      email TEXT,
      notes TEXT,
      winker_resident_id TEXT,
      source TEXT NOT NULL DEFAULT 'local',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (condominium_id) REFERENCES condominiums(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      condominium_id INTEGER NOT NULL,
      resident_id INTEGER,
      resident_name TEXT NOT NULL,
      resident_whatsapp TEXT,
      block TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT '',
      tracking_code TEXT NOT NULL,
      carrier TEXT NOT NULL DEFAULT 'Outro',
      package_type TEXT NOT NULL DEFAULT 'Caixa / Pacote',
      status TEXT NOT NULL DEFAULT 'awaiting_pickup',
      pickup_pin TEXT NOT NULL,
      storage_location TEXT NOT NULL DEFAULT 'Prateleira A',
      label_image TEXT,
      ocr_raw_json TEXT,
      received_by TEXT NOT NULL DEFAULT 'Central Tecnews',
      received_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      picked_up_at TEXT,
      picked_up_by TEXT,
      picked_up_doc TEXT,
      pickup_signature TEXT,
      whatsapp_notified INTEGER NOT NULL DEFAULT 0,
      reminder_count INTEGER NOT NULL DEFAULT 0,
      last_reminder_at TEXT,
      notes TEXT,
      FOREIGN KEY (condominium_id) REFERENCES condominiums(id) ON DELETE CASCADE,
      FOREIGN KEY (resident_id) REFERENCES residents(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS whatsapp_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      package_id INTEGER,
      condominium_id INTEGER,
      resident_id INTEGER,
      resident_name TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'arrival',
      provider TEXT NOT NULL DEFAULT 'simulator',
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'simulated',
      error_detail TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE SET NULL,
      FOREIGN KEY (condominium_id) REFERENCES condominiums(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_residents_condo ON residents(condominium_id);
    CREATE INDEX IF NOT EXISTS idx_packages_condo_status ON packages(condominium_id, status);
    CREATE INDEX IF NOT EXISTS idx_packages_tracking ON packages(tracking_code);
    CREATE INDEX IF NOT EXISTS idx_packages_pin ON packages(pickup_pin);
    CREATE INDEX IF NOT EXISTS idx_whatsapp_created ON whatsapp_messages(created_at DESC);
  `);

  seedDefaultsAndFictionalData();
}

export function getSettings(): AppSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    try {
      merged[row.key] = JSON.parse(row.value);
    } catch {
      merged[row.key] = row.value;
    }
  }
  if (!merged.geminiApiKey && process.env.GEMINI_API_KEY) {
    merged.geminiApiKey = process.env.GEMINI_API_KEY;
  }
  return merged as unknown as AppSettings;
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  );
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined || key === 'geminiApiKeyConfigured') continue;
    upsert.run(key, JSON.stringify(value));
  }
  return getSettings();
}

function formatLocalSqlDatetime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function hoursAgo(hours: number): string {
  return formatLocalSqlDatetime(new Date(Date.now() - hours * 3600 * 1000));
}

function seedDefaultsAndFictionalData(): void {
  const condoCount = (
    db.prepare('SELECT COUNT(*) as c FROM condominiums').get() as { c: number }
  ).c;
  if (condoCount > 0) return;

  const insertCondo = db.prepare(
    'INSERT INTO condominiums (name, address, city, phone, winker_condo_id) VALUES (?, ?, ?, ?, ?)',
  );

  const condos = [
    [
      'Residencial Parque das Flores',
      'Av. das Palmeiras, 1420 — Centro',
      'Curitiba - PR',
      '(41) 3022-4100',
      'WKR-CONDO-101',
    ],
    [
      'Edifício Solaris Tower',
      'Rua Augusto Stresser, 890 — Juvevê',
      'Curitiba - PR',
      '(41) 3022-4105',
      'WKR-CONDO-102',
    ],
    [
      'Condomínio Vista Verde',
      'Rua das Araucárias, 455 — Água Verde',
      'Curitiba - PR',
      '(41) 3022-4112',
      'WKR-CONDO-103',
    ],
    [
      'Torre Atlântica Business & Home',
      'Av. Sete de Setembro, 3210 — Batel',
      'Curitiba - PR',
      '(41) 3022-4120',
      'WKR-CONDO-104',
    ],
  ];

  const condoIds: number[] = [];
  for (const c of condos) {
    const info = insertCondo.run(...c);
    condoIds.push(Number(info.lastInsertRowid));
  }

  const insertResident = db.prepare(
    `INSERT INTO residents (condominium_id, name, block, unit, whatsapp, email, notes, winker_resident_id, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const residentsSeed: Array<
    [number, string, string, string, string, string, string, string]
  > = [
    // Residencial Parque das Flores (condoIds[0])
    [condoIds[0], 'Carlos Eduardo Mendes', 'Bloco A', '101', '5541998123401', 'carlos.mendes@email.com', 'Autoriza esposa Mariana retirar', 'WKR-RES-1001'],
    [condoIds[0], 'Mariana Costa Mendes', 'Bloco A', '101', '5541998123402', 'mariana.costa@email.com', 'Esposa de Carlos Eduardo', 'WKR-RES-1002'],
    [condoIds[0], 'Fernanda Oliveira Lima', 'Bloco A', '204', '5541997345512', 'fernanda.lima@email.com', 'Recebe muitas entregas da Shopee', 'WKR-RES-1003'],
    [condoIds[0], 'Rafael Augusto Pereira', 'Bloco A', '302', '5541996112233', 'rafael.pereira@email.com', '', 'WKR-RES-1004'],
    [condoIds[0], 'Juliana Alves Ferreira', 'Bloco B', '105', '5541995443321', 'juliana.ferreira@email.com', '', 'WKR-RES-1005'],
    [condoIds[0], 'Roberto Henrique Souza', 'Bloco B', '408', '5541991237788', 'roberto.souza@email.com', 'Prefere retirar após 18h', 'WKR-RES-1006'],
    [condoIds[0], 'Patrícia Gomes Rodrigues', 'Bloco B', '502', '5541994889900', 'patricia.rodrigues@email.com', '', 'WKR-RES-1007'],
    [condoIds[0], 'Lucas Vinícius Martins', 'Bloco C', '603', '5541992991144', 'lucas.martins@email.com', 'Pedidos frequentes Mercado Livre', 'WKR-RES-1008'],

    // Edifício Solaris Tower (condoIds[1])
    [condoIds[1], 'Amanda Ribeiro Santos', 'Torre Única', '1102', '5541998776655', 'amanda.ribeiro@email.com', '', 'WKR-RES-2001'],
    [condoIds[1], 'Bruno César Carvalho', 'Torre Única', '804', '5541997665544', 'bruno.carvalho@email.com', '', 'WKR-RES-2002'],
    [condoIds[1], 'Camila Nogueira Dias', 'Torre Única', '1501', '5541996554433', 'camila.dias@email.com', 'Cobertura', 'WKR-RES-2003'],
    [condoIds[1], 'Diego Almeida Rocha', 'Torre Única', '305', '5541995443322', 'diego.rocha@email.com', '', 'WKR-RES-2004'],
    [condoIds[1], 'Beatriz Moreira Castro', 'Torre Única', '702', '5541994332211', 'beatriz.castro@email.com', '', 'WKR-RES-2005'],
    [condoIds[1], 'Thiago Nascimento Silva', 'Torre Única', '1204', '5541993221100', 'thiago.silva@email.com', '', 'WKR-RES-2006'],

    // Condomínio Vista Verde (condoIds[2])
    [condoIds[2], 'Gustavo Henrique Barbosa', 'Bloco 1', '12', '5541998010203', 'gustavo.barbosa@email.com', '', 'WKR-RES-3001'],
    [condoIds[2], 'Larissa Fernandes Teixeira', 'Bloco 1', '24', '5541997020304', 'larissa.teixeira@email.com', '', 'WKR-RES-3002'],
    [condoIds[2], 'Marcelo Duarte Pinto', 'Bloco 2', '31', '5541996030405', 'marcelo.pinto@email.com', '', 'WKR-RES-3003'],
    [condoIds[2], 'Vanessa Cristina Monteiro', 'Bloco 2', '42', '5541995040506', 'vanessa.monteiro@email.com', '', 'WKR-RES-3004'],
    [condoIds[2], 'André Luiz Cardoso', 'Bloco 3', '15', '5541994050607', 'andre.cardoso@email.com', '', 'WKR-RES-3005'],
    [condoIds[2], 'Renata Aparecida Araújo', 'Bloco 3', '28', '5541993060708', 'renata.araujo@email.com', '', 'WKR-RES-3006'],

    // Torre Atlântica (condoIds[3])
    [condoIds[3], 'Dr. Paulo Sérgio Azevedo', 'Torre A', '901', '5541998811223', 'paulo.azevedo@email.com', 'Consultório — secretária pode retirar', 'WKR-RES-4001'],
    [condoIds[3], 'Isabela Cristina Moura', 'Torre A', '1403', '5541997722334', 'isabela.moura@email.com', '', 'WKR-RES-4002'],
    [condoIds[3], 'Eduardo Felipe Ramos', 'Torre B', '506', '5541996633445', 'eduardo.ramos@email.com', '', 'WKR-RES-4003'],
    [condoIds[3], 'Tatiane Lopes Correia', 'Torre B', '1008', '5541995544556', 'tatiane.correia@email.com', '', 'WKR-RES-4004'],
  ];

  const residentIds: number[] = [];
  for (const r of residentsSeed) {
    const info = insertResident.run(
      r[0],
      r[1],
      r[2],
      r[3],
      r[4],
      r[5],
      r[6],
      r[7],
      'local',
    );
    residentIds.push(Number(info.lastInsertRowid));
  }

  const insertPkg = db.prepare(`
    INSERT INTO packages (
      condominium_id, resident_id, resident_name, resident_whatsapp, block, unit,
      tracking_code, carrier, package_type, status, pickup_pin, storage_location,
      received_by, received_at, picked_up_at, picked_up_by, whatsapp_notified, reminder_count, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMsg = db.prepare(`
    INSERT INTO whatsapp_messages (
      package_id, condominium_id, resident_id, resident_name, recipient_phone,
      message_type, provider, body, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const samplePackages = [
    {
      condoIdx: 0,
      resIdx: 2, // Fernanda Oliveira Lima - Bloco A 204
      tracking: 'BR264891204578Z',
      carrier: 'Shopee',
      pkgType: 'Pacote Plástico',
      status: 'awaiting_pickup',
      pin: '4821',
      loc: 'Prateleira A2',
      receivedAt: hoursAgo(2),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 0,
      notes: 'Pacote médio Shopee Xpress',
    },
    {
      condoIdx: 0,
      resIdx: 7, // Lucas Vinícius Martins - Bloco C 603
      tracking: 'MLB44891203388',
      carrier: 'Mercado Livre',
      pkgType: 'Caixa Papelão',
      status: 'awaiting_pickup',
      pin: '7390',
      loc: 'Armário 04',
      receivedAt: hoursAgo(5),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 0,
      notes: 'Caixa Mercado Envios Full',
    },
    {
      condoIdx: 0,
      resIdx: 5, // Roberto Henrique Souza - Bloco B 408 (ATRASADA > 48h)
      tracking: 'TBR99018273645',
      carrier: 'Amazon',
      pkgType: 'Caixa Grande',
      status: 'awaiting_pickup',
      pin: '1954',
      loc: 'Piso / Grandes Volumes',
      receivedAt: hoursAgo(62),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 1,
      notes: 'Amazon Prime — caixa pesada',
    },
    {
      condoIdx: 1,
      resIdx: 8, // Amanda Ribeiro Santos - 1102
      tracking: 'MLB44900112233',
      carrier: 'Mercado Livre',
      pkgType: 'Envelope Bolha',
      status: 'awaiting_pickup',
      pin: '6208',
      loc: 'Gaveta Envelopes',
      receivedAt: hoursAgo(1.5),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 0,
      notes: '',
    },
    {
      condoIdx: 1,
      resIdx: 10, // Camila Nogueira Dias - 1501 (ATRASADA > 48h)
      tracking: 'NL884920115BR',
      carrier: 'Correios',
      pkgType: 'Caixa Pequena',
      status: 'awaiting_pickup',
      pin: '8417',
      loc: 'Prateleira B1',
      receivedAt: hoursAgo(74),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 1,
      notes: 'SEDEX registrado',
    },
    {
      condoIdx: 2,
      resIdx: 15, // Larissa Fernandes Teixeira - Bloco 1 24
      tracking: 'BR269001182934K',
      carrier: 'Shopee',
      pkgType: 'Pacote Plástico',
      status: 'awaiting_pickup',
      pin: '3105',
      loc: 'Prateleira A1',
      receivedAt: hoursAgo(3),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 0,
      notes: '',
    },
    {
      condoIdx: 3,
      resIdx: 20, // Dr. Paulo Sérgio Azevedo - Torre A 901
      tracking: 'JAD181009944221',
      carrier: 'Jadlog',
      pkgType: 'Caixa Média',
      status: 'awaiting_pickup',
      pin: '5542',
      loc: 'Prateleira C1',
      receivedAt: hoursAgo(4),
      pickedUpAt: null,
      pickedUpBy: null,
      reminders: 0,
      notes: 'Material de escritório',
    },
    {
      condoIdx: 0,
      resIdx: 0, // Carlos Eduardo Mendes - Retirada
      tracking: 'TBR88112233445',
      carrier: 'Amazon',
      pkgType: 'Caixa Média',
      status: 'picked_up',
      pin: '2940',
      loc: 'Prateleira A1',
      receivedAt: hoursAgo(26),
      pickedUpAt: hoursAgo(18),
      pickedUpBy: 'Mariana Costa Mendes (Esposa)',
      reminders: 0,
      notes: 'Retirado com PIN validado',
    },
    {
      condoIdx: 1,
      resIdx: 9, // Bruno César Carvalho - Retirada
      tracking: 'MLB44778899001',
      carrier: 'Mercado Livre',
      pkgType: 'Caixa Pequena',
      status: 'picked_up',
      pin: '9083',
      loc: 'Armário 02',
      receivedAt: hoursAgo(30),
      pickedUpAt: hoursAgo(20),
      pickedUpBy: 'Bruno César Carvalho (Próprio)',
      reminders: 0,
      notes: '',
    },
  ];

  for (const p of samplePackages) {
    const res = residentsSeed[p.resIdx];
    const condoName = condos[p.condoIdx][0];
    const unitLabel = `${res[2]} - Apto ${res[3]}`;
    const pkgInfo = insertPkg.run(
      condoIds[p.condoIdx],
      residentIds[p.resIdx],
      res[1],
      res[4],
      res[2],
      res[3],
      p.tracking,
      p.carrier,
      p.pkgType,
      p.status,
      p.pin,
      p.loc,
      'Central Tecnews',
      p.receivedAt,
      p.pickedUpAt,
      p.pickedUpBy,
      1,
      p.reminders,
      p.notes,
    );
    const pkgId = Number(pkgInfo.lastInsertRowid);

    const arrivalBody = `📦 *Tecnews Portaria Virtual — ${condoName}*\n\nOlá, *${res[1]}* (${unitLabel})!\nSua encomenda da *${p.carrier}* chegou na portaria.\n\n• *Rastreio:* ${p.tracking}\n• *Local guardado:* ${p.loc}\n• *Código PIN para retirada:* *${p.pin}*\n\nInforme o código *${p.pin}* na portaria ao retirar. Qualquer dúvida, estamos à disposição!`;
    insertMsg.run(
      pkgId,
      condoIds[p.condoIdx],
      residentIds[p.resIdx],
      res[1],
      res[4],
      'arrival',
      'simulator',
      arrivalBody,
      'simulated',
      p.receivedAt,
    );

    if (p.pickedUpAt && p.pickedUpBy) {
      const receiptBody = `✅ *Comprovante de Retirada — Tecnews Portaria Virtual*\n\nOlá, *${res[1]}* (${unitLabel})!\nConfirmamos a retirada da sua encomenda da *${p.carrier}* (rastreio ${p.tracking}).\n\n• *Retirado por:* ${p.pickedUpBy}\n• *Data/Hora:* ${p.pickedUpAt}\n\nObrigado por utilizar a portaria virtual Tecnews Portaria Virtual.`;
      insertMsg.run(
        pkgId,
        condoIds[p.condoIdx],
        residentIds[p.resIdx],
        res[1],
        res[4],
        'pickup_receipt',
        'simulator',
        receiptBody,
        'simulated',
        p.pickedUpAt,
      );
    }
  }
}
