export function normalizePastedKey(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^['"`]+|['"`]+$/g, '').replace(/\s+/g, '');
}
