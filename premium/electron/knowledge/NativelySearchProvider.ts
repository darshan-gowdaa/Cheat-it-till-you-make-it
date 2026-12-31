import type { SearchProvider } from '../../../electron/premium/contracts';
import type { SearchResultItem } from './TavilySearchProvider';

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Free local web-search provider (no paid backend, no API key required).
 * Queries DuckDuckGo's public HTML search endpoint directly from the device.
 */
export class NativelySearchProvider implements SearchProvider {
  public quotaExhausted = false;

  constructor(_apiKey?: string, _trialToken?: string) {
    // Deliberately ignores hosted API keys; performs direct free lookup instead.
  }

  public async search(query: string, maxResults = 5): Promise<SearchResultItem[]> {
    if (!query?.trim()) return [];
    try {
      const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: controller.signal,
        });
        if (!res.ok) return [];
        const html = await res.text();
        const items: SearchResultItem[] = [];
        const blockRe = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>)?/gi;
        let m: RegExpExecArray | null;
        while ((m = blockRe.exec(html)) && items.length < maxResults) {
          let href = m[1];
          const uddg = href.match(/[?&]uddg=([^&]+)/);
          if (uddg) {
            try { href = decodeURIComponent(uddg[1]); } catch { /* keep raw */ }
          }
          const title = stripHtml(m[2] ?? '');
          const snippet = stripHtml(m[3] ?? m[4] ?? '');
          if (title && href.startsWith('http')) {
            items.push({ url: href, link: href, title, content: snippet, snippet });
          }
        }
        return items;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return [];
    }
  }

  public async extractUrl(url: string): Promise<{ text: string } | null> {
    if (!url || !/^https?:\/\//i.test(url)) return null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const html = await res.text();
        const text = stripHtml(html).slice(0, 24_000);
        return text ? { text } : null;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return null;
    }
  }
}
