/** Keeps only digits so all callers store phones in the same format. */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}
