export const DEMO_VIDEO_URL = '';
export const DEMO_FILM_QUIET_MS = 0;
export const DEMO_FILM_ANSWER_AFTER_MS = 0;
export function demoFilmOpenOptions(platform: string): { activate?: boolean } {
  return platform === 'darwin' ? { activate: false } : {};
}
