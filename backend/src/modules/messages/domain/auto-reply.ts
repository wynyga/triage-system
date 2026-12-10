/**
 * WhatsApp auto-reply for escalated messages: Indonesian, polite, no internal details.
 * The ticket number is included only when the Notion ticket already exists.
 */
export function buildAutoReplyText(customerName: string, ticketRef: string | null): string {
  const base =
    `Halo ${customerName}, terima kasih telah menghubungi kami. ` +
    'Laporan Anda sudah kami terima dan sedang ditangani tim kami dengan prioritas tinggi.';
  return ticketRef ? `${base} Nomor tiket: ${ticketRef}.` : base;
}
