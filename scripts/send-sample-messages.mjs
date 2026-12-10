#!/usr/bin/env node
// Sends a set of realistic customer messages to the webhook, so the dashboard has data.
//
//   pnpm demo:messages                          # http://localhost:3000/api
//   pnpm demo:messages -- http://host:3000/api  # another backend
//
// Every run uses fresh message ids. When WEBHOOK_SECRET is set in the environment,
// each request is signed the same way the backend verifies it.
import { createHmac } from 'node:crypto';

const baseUrl = (
  process.argv[2] ??
  process.env.API_BASE_URL ??
  'http://localhost:3000/api'
).replace(/\/+$/, '');
const secret = process.env.WEBHOOK_SECRET?.trim();
const runId = Date.now().toString(36).toUpperCase();

const samples = [
  ['Budi Santoso', '+6281234567890', 'Aplikasi selalu force close saat saya klik tombol bayar!'],
  [
    'Siti Rahmawati',
    '+6281311112222',
    'Saldo saya terpotong dua kali untuk transaksi yang sama, tolong refund.',
  ],
  [
    'Andi Wijaya',
    '+6285633334444',
    'Tolong tambahkan fitur dark mode di aplikasi, mata saya cepat lelah.',
  ],
  ['Dewi Lestari', '+6287855556666', 'Jam operasional customer service sampai jam berapa ya?'],
  [
    'Rudi Hartono',
    '+6281977778888',
    'Tidak bisa login sejak update kemarin, muncul error 500 terus.',
  ],
  ['Maya Sari', '+6282199990000', 'Terima kasih, pelayanannya cepat dan ramah sekali!'],
  // The mock LLM returns garbage for this marker, to show the safe fallback path.
  ['Tono Prasetyo', '+6281200001111', 'Pesan uji coba untuk fallback AI [mock:invalid]'],
];

let failures = 0;
for (const [index, [customerName, phone, text]] of samples.entries()) {
  const payload = {
    message_id: `DEMO-${runId}-${String(index + 1).padStart(2, '0')}`,
    sender_phone: phone,
    customer_name: customerName,
    message_text: text,
    timestamp: new Date().toISOString(),
  };
  const body = JSON.stringify(payload);
  const headers = { 'content-type': 'application/json' };
  if (secret) {
    headers['x-signature'] = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
  }

  try {
    const response = await fetch(`${baseUrl}/webhooks/incoming-message`, {
      method: 'POST',
      headers,
      body,
    });
    const result = await response.json().catch(() => ({}));
    console.log(
      `${response.status} ${payload.message_id} ${customerName}: ${result.status ?? result.message ?? ''}`,
    );
    if (!response.ok) failures += 1;
  } catch (error) {
    failures += 1;
    console.error(`ERR ${payload.message_id}: ${error instanceof Error ? error.message : error}`);
  }
}

if (failures > 0) {
  console.error(`${failures} request(s) failed. Is the backend running at ${baseUrl}?`);
  process.exitCode = 1;
} else {
  console.log(`Sent ${samples.length} messages. Open the dashboard to watch triage and syncs.`);
}
