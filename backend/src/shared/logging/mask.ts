/**
 * Masks the middle of a phone number for logs: `+6281234567890` -> `+62812****7890`.
 * Short values are masked completely.
 */
export function maskPhone(phone: string): string {
  const visibleStart = 6;
  const visibleEnd = 4;
  if (phone.length <= visibleStart + visibleEnd) {
    return '*'.repeat(phone.length);
  }
  return `${phone.slice(0, visibleStart)}****${phone.slice(-visibleEnd)}`;
}
