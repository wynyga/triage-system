import type {
  Category,
  MessageView,
  Sentiment,
  SyncState,
  SyncStatus,
  TriageSource,
  Urgency,
} from '@triage/contracts';

/**
 * Realistic Indonesian customer messages covering every category, urgency,
 * sync status and triage source. Timestamps are fixed so tests are stable.
 */

const BASE_TIME = Date.parse('2026-12-10T09:00:00.000Z');
const minutesAgo = (minutes: number) => new Date(BASE_TIME - minutes * 60_000).toISOString();

interface SyncSpec {
  status: SyncStatus;
  lastError?: string;
  attempts?: number;
}

function sync(target: SyncState['target'], spec: SyncSpec, at: string, n: number): SyncState {
  const attempts =
    spec.attempts ?? (spec.status === 'skipped' || spec.status === 'pending' ? 0 : 1);
  return {
    target,
    status: spec.status,
    attempts,
    lastError: spec.lastError ?? null,
    externalRef: spec.status === 'success' ? `${target}-ref-${n}` : null,
    updatedAt: at,
  };
}

const SKIPPED: SyncSpec = { status: 'skipped' };

interface FixtureSpec {
  id: string;
  minutesAgo: number;
  customerName: string;
  senderPhone: string;
  messageText: string;
  /** Omitted for a message still waiting for triage. */
  triage?: {
    category: Category;
    sentiment: Sentiment;
    urgency: Urgency;
    summary: string;
    source: TriageSource;
  };
  notion: SyncSpec;
  whatsapp: SyncSpec;
}

function toMessageView(spec: FixtureSpec, index: number): MessageView {
  const receivedAt = minutesAgo(spec.minutesAgo);
  const syncedAt = minutesAgo(spec.minutesAgo - 1);
  return {
    id: spec.id,
    messageId: `wamid.HBgM${String(index + 1).padStart(4, '0')}`,
    senderPhone: spec.senderPhone,
    customerName: spec.customerName,
    messageText: spec.messageText,
    sentAt: minutesAgo(spec.minutesAgo + 0.5),
    receivedAt,
    triage: spec.triage
      ? {
          status: 'completed',
          ...spec.triage,
          overriddenAt: spec.triage.source === 'manual' ? syncedAt : null,
        }
      : {
          status: 'pending',
          category: null,
          sentiment: null,
          urgency: null,
          summary: null,
          source: null,
          overriddenAt: null,
        },
    syncs: [
      sync('notion', spec.notion, syncedAt, index + 1),
      sync('whatsapp', spec.whatsapp, syncedAt, index + 1),
    ],
  };
}

const specs: FixtureSpec[] = [
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e01',
    minutesAgo: 1,
    customerName: 'Rina Wulandari',
    senderPhone: '+6281234567801',
    messageText: 'Kak, pesanan saya #INV-20391 sudah 5 hari belum sampai. Tolong dicek ya.',
    notion: { status: 'pending' },
    whatsapp: { status: 'pending' },
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e02',
    minutesAgo: 4,
    customerName: 'Budi Santoso',
    senderPhone: '+6281234567802',
    messageText:
      'Aplikasi tidak bisa login sejak pagi, selalu muncul "Terjadi kesalahan (500)". Saya sudah ' +
      'coba hapus cache, install ulang, dan ganti jaringan dari WiFi ke data seluler tapi tetap ' +
      'sama. Saya harus bayar tagihan supplier hari ini sebelum jam 3 sore dan semua saldo ada di ' +
      'aplikasi. Mohon segera dibantu, ini sangat mendesak!',
    triage: {
      category: 'Bug/Technical Issue',
      sentiment: 'Negative',
      urgency: 'Critical',
      summary:
        'Customer cannot log in (error 500) since this morning and must pay a supplier today. ' +
        'Investigate the login outage immediately.',
      source: 'llm',
    },
    notion: { status: 'failed', lastError: 'HTTP 429 after 4 attempts', attempts: 4 },
    whatsapp: { status: 'success' },
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e03',
    minutesAgo: 9,
    customerName: 'Siti Rahmawati',
    senderPhone: '+6281234567803',
    messageText:
      'Saya ditagih dua kali untuk langganan bulan Desember, total Rp298.000. Minta refund satu ya.',
    triage: {
      category: 'Billing',
      sentiment: 'Negative',
      urgency: 'High',
      summary: 'Customer was charged twice (Rp298,000) for the December subscription. Refund one.',
      source: 'llm',
    },
    notion: { status: 'success' },
    whatsapp: {
      status: 'failed',
      lastError: 'Timeout after 5000 ms (4 attempts)',
      attempts: 4,
    },
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e04',
    minutesAgo: 15,
    customerName: 'Agus Pratama',
    senderPhone: '+6281234567804',
    messageText:
      'Saldo saya terpotong Rp2.500.000 tapi transfer ke rekening BCA statusnya gagal. Uangnya ke mana?',
    triage: {
      category: 'Billing',
      sentiment: 'Negative',
      urgency: 'Critical',
      summary:
        'Rp2,500,000 was debited but the transfer failed. Trace the funds and reverse the debit.',
      source: 'llm',
    },
    notion: { status: 'pending', attempts: 2 },
    whatsapp: { status: 'pending', attempts: 1 },
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e05',
    minutesAgo: 22,
    customerName: 'Dewi Lestari',
    senderPhone: '+6281234567805',
    messageText: 'Kode OTP tidak pernah masuk ke HP saya, jadi tidak bisa verifikasi akun baru.',
    triage: {
      category: 'Bug/Technical Issue',
      sentiment: 'Negative',
      urgency: 'High',
      summary: 'OTP codes are not delivered, so the customer cannot verify a new account.',
      source: 'manual',
    },
    notion: { status: 'success' },
    whatsapp: { status: 'success' },
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e06',
    minutesAgo: 31,
    customerName: 'Hendra Gunawan',
    senderPhone: '+6281234567806',
    messageText: 'Halo, mau tanya jam operasional customer service hari Sabtu sampai jam berapa?',
    triage: {
      category: 'General Inquiry',
      sentiment: 'Neutral',
      urgency: 'Medium',
      summary: 'Automatic analysis unavailable; default values applied. Please review manually.',
      source: 'fallback',
    },
    notion: SKIPPED,
    whatsapp: SKIPPED,
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e07',
    minutesAgo: 45,
    customerName: 'Putri Maharani',
    senderPhone: '+6281234567807',
    messageText:
      'Bisa tambahkan fitur export laporan transaksi ke Excel? Biar gampang rekap bulanan.',
    triage: {
      category: 'Feature Request',
      sentiment: 'Neutral',
      urgency: 'Medium',
      summary: 'Customer asks for an Excel export of transaction reports for monthly bookkeeping.',
      source: 'llm',
    },
    notion: SKIPPED,
    whatsapp: SKIPPED,
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e08',
    minutesAgo: 58,
    customerName: 'Yusuf Hidayat',
    senderPhone: '+6281234567808',
    messageText: 'Terima kasih, CS-nya ramah dan masalah saya kemarin langsung beres. Mantap!',
    triage: {
      category: 'General Inquiry',
      sentiment: 'Positive',
      urgency: 'Low',
      summary: 'Customer thanks support for quickly resolving yesterday’s issue. No action needed.',
      source: 'llm',
    },
    notion: SKIPPED,
    whatsapp: SKIPPED,
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e09',
    minutesAgo: 73,
    customerName: 'Maya Anggraini',
    senderPhone: '+6281234567809',
    messageText: 'Data riwayat transaksi saya bulan November hilang semua dari aplikasi!',
    triage: {
      category: 'Bug/Technical Issue',
      sentiment: 'Negative',
      urgency: 'Critical',
      summary: 'All November transaction history disappeared from the app. Check for data loss.',
      source: 'llm',
    },
    notion: { status: 'failed', lastError: 'HTTP 429 after 4 attempts', attempts: 4 },
    whatsapp: { status: 'failed', lastError: 'HTTP 503 after 4 attempts', attempts: 4 },
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e10',
    minutesAgo: 96,
    customerName: 'Fajar Nugroho',
    senderPhone: '+6281234567810',
    messageText: 'Kapan invoice bulan ini dikirim ke email? Saya perlu untuk laporan kantor.',
    triage: {
      category: 'Billing',
      sentiment: 'Neutral',
      urgency: 'Low',
      summary: 'Customer asks when this month’s invoice will be emailed.',
      source: 'llm',
    },
    notion: SKIPPED,
    whatsapp: SKIPPED,
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e11',
    minutesAgo: 130,
    customerName: 'Indah Permatasari',
    senderPhone: '+6281234567811',
    messageText: 'Mode gelap di aplikasi bakal keren banget, mata saya cepat capek kalau malam.',
    triage: {
      category: 'Feature Request',
      sentiment: 'Positive',
      urgency: 'Low',
      summary: 'Customer would like a dark mode to reduce eye strain at night.',
      source: 'llm',
    },
    notion: SKIPPED,
    whatsapp: SKIPPED,
  },
  {
    id: '0b7c1a52-4c1e-4b8e-9d0f-1a2b3c4d5e12',
    minutesAgo: 185,
    customerName: 'Rudi Hartono',
    senderPhone: '+6281234567812',
    messageText:
      'Pembayaran QRIS di merchant selalu gagal sejak update terbaru, tolong diperbaiki.',
    triage: {
      category: 'Bug/Technical Issue',
      sentiment: 'Negative',
      urgency: 'High',
      summary: 'QRIS payments fail at merchants since the latest app update.',
      source: 'llm',
    },
    notion: { status: 'success' },
    whatsapp: { status: 'success', attempts: 2 },
  },
];

/** A fresh deep copy each call, so mutations in one test never leak into another. */
export function createFixtureMessages(): MessageView[] {
  return specs.map(toMessageView);
}

/** Ids of fixtures with a notable state, for tests. */
export const fixtureIds = {
  pendingTriage: specs[0]!.id,
  criticalNotionFailed: specs[1]!.id,
  billingWhatsappFailed: specs[2]!.id,
  manual: specs[4]!.id,
  fallback: specs[5]!.id,
} as const;
