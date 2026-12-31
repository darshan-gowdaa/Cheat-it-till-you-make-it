import type { SearchProvider } from '../../../../electron/premium/contracts';

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function resolveFromUrl(
  url: string,
  provider: SearchProvider | null | undefined,
  _hint?: string,
): Promise<{ text: string } | null> {
  if (!url || !/^https?:\/\//i.test(url.trim())) return null;
  const cleanUrl = url.trim();

  // 1. Try provider's extractUrl when available
  const maybeExtract = (provider as { extractUrl?: (u: string) => Promise<{ text?: string; raw_content?: string } | string | null> } | null)?.extractUrl;
  if (typeof maybeExtract === 'function') {
    try {
      const extracted = await maybeExtract.call(provider, cleanUrl);
      if (typeof extracted === 'string' && extracted.trim().length >= 80) {
        return { text: extracted.trim() };
      }
      if (extracted && typeof extracted === 'object') {
        const text = (extracted.text ?? extracted.raw_content ?? '').trim();
        if (text.length >= 80) return { text };
      }
    } catch {
      // fall through to direct fetch
    }
  }

  // 2. Direct fetch fallback
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(cleanUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? '';
      const body = await res.text();
      const text = contentType.includes('text/plain') ? body.trim() : htmlToText(body);
      return text.length >= 40 ? { text: text.slice(0, 40_000) } : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
