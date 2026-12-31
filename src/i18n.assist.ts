// src/i18n.assist.ts
//
// The overlay's live helpers. English source →
// [ru, zh, ja, es, pt], one row per sentence, the same shape as src/i18n.trial.ts.
//
// The rows must match the strings those components pass to t() exactly:
// src/lib/__tests__/AssistI18n2026_10_15.test.mjs fails on a missing row.

type Row = readonly [ru: string, zh: string, ja: string, es: string, pt: string];

const ROWS: Record<string, Row> = {
  // ── Overlay: live helpers ──
  'What did I miss?': ['Что я пропустил?', '我错过了什么？', '何を聞き逃した？', '¿Qué me perdí?', 'O que eu perdi?'],
  'Define': ['Объяснить', '解释', '意味', 'Definir', 'Definir'],
  'Sound smart': ['Умная мысль', '说点有见地的', '鋭い一言', 'Aporta algo', 'Parecer inteligente'],

};

function column(i: 0 | 1 | 2 | 3 | 4): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const ASSIST_EN = Object.freeze(Object.keys(ROWS));
export const ASSIST_RU = column(0);
export const ASSIST_ZH = column(1);
export const ASSIST_JA = column(2);
export const ASSIST_ES = column(3);
export const ASSIST_PT = column(4);
