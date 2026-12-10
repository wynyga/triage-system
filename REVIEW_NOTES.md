# REVIEW_NOTES — Bagian C: Code Review & Regression Check (Laravel)

**PR yang ditinjau:** integrasi `OrderStatusController::updateStatus` dengan layanan AI Triage
(`$this->aiTriageClient->notifyIncident(...)`).

**Rekomendasi: _Request changes_ — belum aman dirilis ke production.**
Tujuan PR-nya tepat (memberi sinyal insiden ke AI Triage), tetapi cara pemanggilannya membuat
fitur inti `updateStatus` ikut bergantung pada layanan sekunder, dan membuka risiko pesan
WhatsApp ganda ke pelanggan. Temuan diurutkan dari yang paling berat.

| #   | Temuan                                                                       | Tingkat                                                      |
| --- | ---------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | Panggilan sinkron ke AI Triage di dalam request, tanpa timeout               | Blocker                                                      |
| 2   | Exception setelah `save()` → klien menerima 500 padahal status sudah berubah | Blocker                                                      |
| 3   | Dua sistem bisa mengirim WhatsApp ke pelanggan yang sama                     | Blocker                                                      |
| 4   | `notifyIncident` dipanggil di setiap perubahan status, bukan hanya insiden   | Major                                                        |
| 5   | Input `status` tidak divalidasi dan tidak ada otorisasi                      | Major (sudah ada sebelum PR, tetapi PR memperluas dampaknya) |
| 6   | Tidak idempoten: retry klien memicu notifikasi dan insiden berulang          | Major                                                        |
| 7   | Data pribadi (nomor telepon) dikirim ke layanan AI tanpa kebutuhan jelas     | Major                                                        |
| 8   | Race condition pada `$oldStatus`                                             | Minor                                                        |
| 9   | Typo spasi pada teks WhatsApp, response membocorkan seluruh model            | Minor                                                        |

---

## 1. Validasi alur logika & risiko production

Alur setelah PR, per request:

```
findOrFail → save() → [sendWhatsApp jika delayed] → notifyIncident (HTTP sinkron) → response
                ▲ data sudah tersimpan di sini      ▲ titik rawan baru
```

**a. Latensi `updateStatus` sekarang ditentukan oleh AI Triage.** Panggilan HTTP berjalan di
dalam siklus request. Jika AI Triage lambat (LLM bisa butuh beberapa detik), setiap perubahan
status ikut lambat. Implementasi `AiTriageClient` tidak terlihat di PR; jika memakai Laravel HTTP
client tanpa `timeout()` eksplisit, batas default-nya 30 detik, dan jika memakai Guzzle/cURL
langsung defaultnya bahkan tanpa batas. Satu request bisa menggantung sampai batas itu,
`max_execution_time`, atau timeout proxy/load balancer.

**b. Kehabisan worker (cascading failure).** Saat AI Triage _down_ dan request menggantung, worker
PHP-FPM tertahan. Di jam sibuk, pool worker habis dan **seluruh aplikasi** ikut lambat atau
tidak merespons — bukan hanya endpoint ini. Layanan sekunder menjatuhkan layanan utama.

**c. Status tersimpan, tetapi klien menerima error (inkonsistensi).** `save()` sudah terjadi
sebelum `notifyIncident`. Jika `notifyIncident` melempar exception (timeout, 500, DNS gagal),
klien menerima HTTP 500 **padahal status pesanan sudah berubah**, dan WhatsApp keterlambatan
mungkin **sudah terkirim**. Klien/operator yang mengira gagal akan mencoba lagi (lihat poin d).

**d. Retry klien menghasilkan efek samping ganda.** Pada percobaan kedua, `$oldStatus` sudah
`delayed`, jadi WhatsApp tidak terkirim lagi (bagus), tetapi `notifyIncident` **terkirim lagi**
dan berpotensi membuat insiden ganda di AI Triage / Notion, karena tidak ada kunci idempotensi.

**e. Tidak ada transaksi atau batas yang jelas.** Tidak ada `DB::transaction`, tidak ada
`afterCommit`. Jika di kemudian hari `save()` dipindah ke dalam transaksi, panggilan eksternal
bisa terkirim untuk data yang akhirnya di-_rollback_.

**f. Kegagalan sunyi tidak terdeteksi.** Kebalikannya: jika `AiTriageClient` menelan exception
secara internal, insiden hilang tanpa jejak — tidak ada retry, log terstruktur, atau metrik.

**g. Dampak ke test & CI.** Feature test `updateStatus` yang ada sekarang akan melakukan HTTP
sungguhan atau gagal, kecuali `AiTriageClient` di-_fake_. Ini harus terlihat di PR.

## 2. Dampak regresi & pengalaman pelanggan (WhatsApp)

Layanan AI Triage (Bagian A) mengirim **WhatsApp auto-reply** untuk urgensi High/Critical.
Controller ini juga mengirim WhatsApp saat status menjadi `delayed`. Tanpa koordinasi:

**a. Pesan ganda untuk satu kejadian.** Order menjadi `delayed` → controller mengirim "pesanan
mengalami keterlambatan", lalu AI Triage menganalisis event yang sama, menilai urgensi High, dan
mengirim auto-reply kedua. Pelanggan menerima dua pesan berbeda untuk satu masalah.

**b. Isi pesan yang bertentangan.** Pesan pertama mengatakan pesanan terlambat; auto-reply AI
bisa berbunyi "laporan Anda sedang ditangani dengan prioritas tinggi" padahal pelanggan
**tidak melapor apa pun**. Ini membingungkan dan menurunkan kepercayaan.

**c. Masalah kontrak data.** Payload `notifyIncident` berisi `order_id`, `customer_phone`,
`status` — **tanpa** `message_text`, `message_id`, `customer_name`, atau `timestamp`. Jika
dipaksa masuk ke webhook AI Triage, payload ini akan ditolak validasi (400), atau — lebih
buruk — diproses dengan `message_text` kosong sehingga LLM menghasilkan klasifikasi sampah.
Perubahan status order **bukan** pesan pelanggan, jadi semestinya punya endpoint/event sendiri.

**d. Banjir pesan & risiko akun WhatsApp.** Karena `notifyIncident` terpicu di setiap perubahan
status (poin 4), operasi massal (misalnya batch update 1.000 order menjadi `shipped`) bisa
memicu ratusan auto-reply. WhatsApp Business API memiliki rate limit dan kebijakan kualitas;
pesan yang tidak diharapkan pelanggan meningkatkan laporan spam dan bisa menurunkan
_quality rating_ atau membatasi nomor pengirim — ini berdampak ke **semua** notifikasi existing.

**e. Urutan tidak terjamin.** Dua pengirim berbeda berarti urutan pesan di HP pelanggan tidak
dapat diprediksi (auto-reply bisa tiba sebelum pemberitahuan keterlambatan).

**f. Opt-out & jam tenang tidak konsisten.** Jika sistem existing menghormati preferensi
pelanggan (opt-out, jam kirim), layanan AI Triage tidak mengetahuinya. Regulasi pelindungan
data pribadi juga menuntut tujuan pemrosesan yang jelas atas nomor telepon.

**g. Regresi kecil yang sudah ada.** `"Halo{$order->customer_name}"` tidak memiliki spasi —
pelanggan menerima "HaloBudi". Sepele, tetapi langsung terlihat oleh pelanggan.

## 3. Checklist validasi pre-release & saran arsitektur

### a. Wajib sebelum merge (blocker)

- [ ] **Keluarkan panggilan eksternal dari request.** Kirim lewat **queued job**
      (`NotifyAiTriageJob implements ShouldQueue`) atau event + queued listener, di-_dispatch_
      dengan `afterCommit()` agar hanya terkirim setelah data benar-benar tersimpan. Endpoint
      tetap merespons cepat walau AI Triage _down_.
- [ ] **Timeout & retry di job, bukan di request:** `Http::timeout(5)->connectTimeout(2)`,
      `$tries`, `backoff()` eksponensial, `retryUntil()`, dan `failed()` yang mencatat ke log /
      alerting. Respons 4xx (selain 429) tidak di-_retry_.
- [ ] **Kegagalan AI Triage tidak boleh mengubah hasil `updateStatus`.** Tambahkan test:
      AI Triage melempar exception → endpoint tetap 200 dan status tersimpan.
- [ ] **Satu pemilik notifikasi pelanggan.** Tetapkan satu layanan sebagai satu-satunya
      pengirim WhatsApp ke pelanggan (disarankan: `NotificationService` existing). AI Triage
      untuk event order **tidak** mengirim auto-reply; ia cukup membuat/menaikkan tiket internal.
      Secara teknis: field `source: "order_status"` + flag `suppress_customer_reply: true`, atau
      endpoint terpisah `POST /api/events/order-status`.
- [ ] **Kontrak payload disepakati** dan diuji dengan contract test di kedua sisi.

### b. Perbaikan logika

- [ ] Panggil `notifyIncident` **hanya untuk transisi yang memang insiden** (mis. → `delayed`,
      `failed`, `cancelled`) dan **hanya saat status berubah** (`$order->wasChanged('status')`).
- [ ] **Validasi input**: `FormRequest` dengan `Rule::enum(OrderStatus::class)`; tolak status
      yang tidak dikenal. Pertimbangkan _state machine_ agar transisi ilegal (mis.
      `delivered → pending`) ditolak.
- [ ] **Otorisasi**: `$this->authorize('updateStatus', $order)` / Policy.
- [ ] **Idempotensi**: kirim `idempotency_key` (mis. `order:{id}:status:{status}:{updated_at}`)
      ke AI Triage, dan `ShouldBeUnique` pada job agar event yang sama tidak diproses dua kali.
- [ ] **Race condition**: query `lockForUpdate()` di dalam transaksi atau update kondisional
      (`where('status', $oldStatus)`) agar dua request bersamaan tidak sama-sama mengirim
      WhatsApp keterlambatan.
- [ ] **Minimalkan data pribadi**: kirim `order_id` saja bila AI Triage bisa mengambil detail
      lewat API; jika harus mengirim nomor telepon, dokumentasikan tujuannya dan _mask_ di log.
- [ ] **Response**: gunakan `OrderResource` alih-alih mengembalikan seluruh model (menghindari
      kebocoran atribut seperti nomor telepon atau field internal).
- [ ] Perbaiki teks: `"Halo {$order->customer_name}, ..."` dan pindahkan ke template/`lang`.

### c. Testing

- [ ] Feature test dengan `Http::fake()` / `Queue::fake()` untuk: status → `delayed` mengirim
      tepat satu WhatsApp dan men-_dispatch_ satu job; status non-insiden tidak men-_dispatch_
      job; status yang sama dikirim dua kali tidak menghasilkan efek samping ganda.
- [ ] Test kegagalan: AI Triage timeout / 500 → `updateStatus` tetap 200; job masuk retry lalu
      `failed()` tercatat.
- [ ] Regression test notifikasi existing: teks, nomor tujuan, dan jumlah pesan untuk transisi
      `delayed` tidak berubah dibanding sebelum PR.
- [ ] Test validasi & otorisasi: status tidak valid → 422, user tanpa hak → 403.

### d. Rilis & operasional

- [ ] **Feature flag** (mis. Laravel Pennant / config) untuk `notifyIncident`, default **off**;
      aktifkan bertahap (sebagian order atau sebagian waktu) dan pastikan bisa dimatikan tanpa deploy.
- [ ] Jalankan dulu dalam **mode shadow**: kirim event ke AI Triage dengan
      `suppress_customer_reply` aktif, bandingkan hasil, baru aktifkan sepenuhnya.
- [ ] **Observability**: log terstruktur (order id, durasi, status HTTP, tanpa nomor telepon
      utuh), metrik panjang antrean & rasio gagal job, alert bila rasio gagal naik.
- [ ] **Circuit breaker** sederhana (mis. hitung kegagalan di cache; jika melewati ambang,
      lewati pemanggilan untuk sementara) agar antrean tidak menumpuk saat AI Triage _down_.
- [ ] Pastikan **queue worker** dan **Horizon/supervisor** sudah ada di production, plus
      kapasitas Redis/DB untuk tabel `failed_jobs`.
- [ ] **Load test** endpoint `updateStatus` dengan AI Triage disimulasikan lambat (mis. 10 dtk)
      untuk membuktikan latensi endpoint tidak terpengaruh.
- [ ] **Rollback plan**: matikan flag; job yang tersisa di antrean aman dibuang/diproses ulang.

### Sketsa arah perbaikan (bukan implementasi penuh)

```php
public function updateStatus(UpdateOrderStatusRequest $request, Order $order)
{
    $this->authorize('updateStatus', $order);

    [$order, $oldStatus] = DB::transaction(function () use ($order, $request) {
        // Kunci baris agar dua request bersamaan tidak sama-sama memproses transisi yang sama.
        $locked = Order::whereKey($order->getKey())->lockForUpdate()->firstOrFail();
        $oldStatus = $locked->status;
        $locked->status = $request->enum('status', OrderStatus::class);
        $locked->save();
        return [$locked, $oldStatus];
    });

    if ($order->wasChanged('status')) {
        // Listener: ShouldQueue + afterCommit, jadi tidak ada panggilan eksternal di dalam request.
        OrderStatusChanged::dispatch($order, $oldStatus);
    }

    return new OrderResource($order);
}

// Listener (ShouldQueue):
// - kirim WhatsApp keterlambatan via NotificationService (satu-satunya pengirim ke pelanggan)
// - jika transisi termasuk insiden dan feature flag aktif: NotifyAiTriageJob
//   (timeout, backoff, idempotency_key, suppress_customer_reply = true)
```

---

### Keterkaitan dengan layanan yang saya bangun (Bagian A)

Prinsip yang sama sudah diterapkan di layanan AI Triage pada repo ini, sehingga rekomendasi di
atas konsisten dengan implementasi saya:

- Webhook hanya menyimpan dan mengantrekan, lalu merespons `202` — tidak menunggu LLM atau
  layanan pihak ketiga.
- `message_id` sebagai kunci idempotensi; pengiriman ulang tidak diproses dua kali.
- Sinkronisasi Notion/WhatsApp berjalan di worker dengan timeout, exponential backoff + jitter,
  menghormati `Retry-After`, dan status per integrasi yang bisa di-_retry_ manual.
- Satu baris sinkronisasi per (pesan, target) dengan unique constraint, sehingga auto-reply
  WhatsApp tidak pernah terkirim dua kali untuk pesan yang sama.
