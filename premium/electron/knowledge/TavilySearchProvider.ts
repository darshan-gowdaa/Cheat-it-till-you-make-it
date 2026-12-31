import type { SearchProvider } from '../../../electron/premium/contracts';

export interface SearchResultItem {
  url?: string;
  link?: string;
  title?: string;
  content?: string;
  snippet?: string;
}

export class TavilySearchProvider implements SearchProvider {
  public quotaExhausted = false;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  public async search(query: string, maxResults = 5): Promise<SearchResultItem[]> {
    if (!this.apiKey?.trim()) return [];
    try {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: this.apiKey,
          query,
          max_results: maxResults,
          include_answer: false,
        }),
      });
      if (res.status === 429 || res.status === 432 || res.status === 433) {
        this.quotaExhausted = true;
        return [];
      }
      if (!res.ok) return [];
      const data = (await res.json()) as {
        results?: Array<{ url?: string; title?: string; content?: string }>;
      };
      return (data.results ?? []).map((r) => ({
        url: r.url,
        link: r.url,
        title: r.title,
        content: r.content,
        snippet: r.content,
      }));
    } catch {
      return [];
    }
  }

  public async extractUrl(url: string): Promise<{ text: string; title?: string } | null> {
    if (!this.apiKey?.trim() || !url) return null;
    try {
      const res = await fetch('https://api.tavily.com/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: this.apiKey, urls: [url] }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { results?: Array<{ raw_content?: string; url?: string }> };
      const first = data.results?.[0];
      return first?.raw_content ? { text: first.raw_content } : null;
    } catch {
      return null;
    }
  }
}
