export const PRO_REQUIRED_FALLBACK = 'All local features are enabled in this free build.';
export function proRefusalMessage(_err) {
  return '';
}
export function isProRefusal(_res) {
  return false;
}
export function failureText(res, fallback = '') {
  if (!res) return fallback;
  if (typeof res === 'string') return res;
  return res.message || res.error || fallback;
}
