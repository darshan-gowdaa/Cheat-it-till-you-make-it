const COMP_PATTERNS = [
  /\b(salary|compensation|comp package|base pay|base salary|total comp|tc\b|ote\b|equity|rsu|rsus|stock options|vesting|sign[- ]?on bonus|signing bonus|annual bonus|bonus structure|pay band|salary band|salary range|target comp|counter[- ]?offer|offer letter|expected salary|compensation expectations?)\b/i,
  /(?:\$|€|£|₹)\s?\d{2,3}(?:,\d{3})+/,
  /(?:\$|€|£|₹)\s?\d{2,4}\s*[kK]\b/,
  /\b\d{2,3}\s*[kK]\s*(?:base|total|annual|per year|\/yr|a year|usd|eur|gbp|cad|aud|inr)\b/i,
  /\b(?:lpa|lakhs? per annum|crore)\b/i,
];

export function textHasCompEvidence(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  return COMP_PATTERNS.some((re) => re.test(text));
}

export interface NegotiationState {
  active: boolean;
  phase: 'idle' | 'anchored' | 'countering' | 'closing';
  theirOffer: number | null;
  yourTarget: number | null;
  currency: string;
  turnCount: number;
  lastUpdatedAt: string | null;
  lastSnippet: string;
}

function parseOfferAmount(text: string): { amount: number; currency: string } | null {
  const m = text.match(/(\$|€|£|₹|USD|EUR|GBP|CAD|AUD|INR)?\s?(\d{1,3}(?:,\d{3})+|\d{2,4}\s*[kK]|\d{5,7})/);
  if (!m) return null;
  const rawSym = (m[1] ?? '$').toUpperCase();
  const currency =
    rawSym === '€' || rawSym === 'EUR' ? 'EUR'
      : rawSym === '£' || rawSym === 'GBP' ? 'GBP'
        : rawSym === '₹' || rawSym === 'INR' ? 'INR'
          : rawSym === 'CAD' ? 'CAD'
            : rawSym === 'AUD' ? 'AUD'
              : 'USD';
  const rawNum = m[2].replace(/,/g, '').trim();
  const mult = /k$/i.test(rawNum) ? 1000 : 1;
  const amount = Math.round(parseFloat(rawNum.replace(/k$/i, '')) * mult);
  if (!Number.isFinite(amount) || amount < 15000 || amount > 5_000_000) return null;
  return { amount, currency };
}

export class NegotiationConversationTracker {
  private state: NegotiationState = {
    active: false,
    phase: 'idle',
    theirOffer: null,
    yourTarget: null,
    currency: 'USD',
    turnCount: 0,
    lastUpdatedAt: null,
    lastSnippet: '',
  };

  public ingestUtterance(text: string): boolean {
    if (!textHasCompEvidence(text)) return false;
    const parsed = parseOfferAmount(text);
    this.state.active = true;
    this.state.turnCount += 1;
    this.state.lastUpdatedAt = new Date().toISOString();
    this.state.lastSnippet = text.slice(0, 240);
    if (parsed) {
      this.state.theirOffer = parsed.amount;
      this.state.currency = parsed.currency;
      this.state.yourTarget = Math.round((parsed.amount * 1.15) / 1000) * 1000;
      this.state.phase = this.state.turnCount > 2 ? 'countering' : 'anchored';
    } else if (this.state.phase === 'idle') {
      this.state.phase = 'anchored';
    }
    return true;
  }

  public getState(): NegotiationState {
    return { ...this.state };
  }

  public isActive(): boolean {
    return this.state.active;
  }

  public reset(): void {
    this.state = {
      active: false,
      phase: 'idle',
      theirOffer: null,
      yourTarget: null,
      currency: 'USD',
      turnCount: 0,
      lastUpdatedAt: null,
      lastSnippet: '',
    };
  }
}
