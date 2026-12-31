/**
 * Checkout & external billing URLs removed in this free local build.
 * Kept as empty strings so legacy imports remain type-safe without linking to paid plans.
 */
export const CHECKOUT_URLS = {
  pro: '',
  proYearly: '',
  proLifetime: '',
  apiStandard: '',
  apiPro: '',
  apiMax: '',
  apiUltra: '',
  apiStandardYearly: '',
  apiProYearly: '',
  apiMaxYearly: '',
  apiUltraYearly: '',
  apiUnlimited: '',
  apiUnlimitedYearly: '',
  packLight: '',
  packHeavy: '',
  apiStandardOnce: '',
  apiProOnce: '',
  apiMaxOnce: '',
  apiUltraOnce: '',
  apiUnlimitedOnce: '',
  proYearOnce: '',
} as const;

export const ONE_TIME_URLS: Readonly<Record<string, string>> = {};

export const PRICING_PAGE_URL = '';
