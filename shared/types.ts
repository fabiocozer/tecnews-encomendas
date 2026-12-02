export type CarrierType =
  | 'Mercado Livre'
  | 'Shopee'
  | 'Amazon'
  | 'Correios'
  | 'Jadlog'
  | 'Loggi'
  | 'Magalu'
  | 'Shein'
  | 'Outro';

export type PackageStatus = 'awaiting_pickup' | 'picked_up' | 'returned';

export type WhatsAppProviderType = 'simulator' | 'meta_cloud' | 'evolution' | 'zapi';

export interface Condominium {
  id: number;
  name: string;
  address: string;
  city: string;
  phone: string;
  winker_condo_id: string | null;
  active: number;
  created_at: string;
  resident_count?: number;
  pending_packages?: number;
  overdue_packages?: number;
}

export interface Resident {
  id: number;
  condominium_id: number;
  condominium_name?: string;
  name: string;
  block: string;
  unit: string;
  whatsapp: string;
  email: string | null;
  notes: string | null;
  winker_resident_id: string | null;
  source: 'local' | 'csv' | 'winker';
  active: number;
  created_at: string;
}

export interface PackageRecord {
  id: number;
  condominium_id: number;
  condominium_name?: string;
  resident_id: number | null;
  resident_name: string;
  resident_whatsapp: string | null;
  block: string;
  unit: string;
  tracking_code: string;
  carrier: CarrierType | string;
  package_type: string;
  status: PackageStatus;
  pickup_pin: string;
  storage_location: string;
  label_image: string | null;
  ocr_raw_json: string | null;
  received_by: string;
  received_at: string;
  picked_up_at: string | null;
  picked_up_by: string | null;
  picked_up_doc: string | null;
  pickup_signature: string | null;
  whatsapp_notified: number;
  reminder_count: number;
  last_reminder_at: string | null;
  notes: string | null;
}

export interface WhatsAppMessage {
  id: number;
  package_id: number | null;
  condominium_id: number | null;
  condominium_name?: string;
  resident_id: number | null;
  resident_name: string;
  recipient_phone: string;
  message_type: 'arrival' | 'reminder' | 'pickup_receipt' | 'test';
  provider: WhatsAppProviderType;
  body: string;
  status: 'simulated' | 'sent' | 'failed';
  error_detail: string | null;
  created_at: string;
}

export interface LabelExtractionResult {
  source: 'gemini' | 'barcode_only' | 'demo';
  carrier: CarrierType;
  trackingCode: string;
  recipientName: string;
  block: string;
  unit: string;
  rawText: string;
  confidence: number;
  notes: string;
  matchedResidents: Array<{
    resident: Resident;
    score: number;
    reasons: string[];
  }>;
  warning?: string;
}

export interface AppSettings {
  companyName: string;
  geminiApiKey: string;
  geminiApiKeyConfigured?: boolean;
  geminiModel: string;
  whatsappProvider: WhatsAppProviderType;
  metaAccessToken: string;
  metaPhoneNumberId: string;
  evolutionApiUrl: string;
  evolutionApiKey: string;
  evolutionInstance: string;
  zapiInstanceId: string;
  zapiToken: string;
  zapiClientToken: string;
  overdueHours: number;
  arrivalTemplate: string;
  reminderTemplate: string;
  pickupTemplate: string;
  winkerEnabled: boolean;
  winkerApiUrl: string;
  winkerApiToken: string;
  winkerLastSync: string | null;
}

export interface DashboardSummary {
  awaitingPickup: number;
  receivedToday: number;
  overdueCount: number;
  pickedUpMonth: number;
  whatsappSentToday: number;
  totalCondominiums: number;
  totalResidents: number;
  overdueHoursThreshold: number;
  byCarrier: Array<{ carrier: string; count: number }>;
  byCondominium: Array<{
    id: number;
    name: string;
    awaiting: number;
    overdue: number;
    receivedToday: number;
    residents: number;
  }>;
  overduePackages: PackageRecord[];
  recentPackages: PackageRecord[];
}
