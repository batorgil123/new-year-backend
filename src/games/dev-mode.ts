import type { Request } from 'express';

// Developer mode (GAMES_SPEC §11). Needs DEV_MODE=true AND NODE_ENV=development,
// so a production deploy (NODE_ENV=production, or unset) can never turn it on.
export function isDevMode(): boolean {
  return (
    process.env.DEV_MODE === 'true' && process.env.NODE_ENV === 'development'
  );
}

/** Header the DEV panel sends to override the clock for this browser session. */
export const DEV_NOW_HEADER = 'x-dev-now';

/** Current time, or the DEV panel's override when developer mode is on. */
export function requestNow(req: Request): Date {
  if (isDevMode()) {
    const raw = req.headers[DEV_NOW_HEADER];
    const value = Array.isArray(raw) ? raw[0] : raw;
    const t = value ? Date.parse(value) : NaN;
    if (Number.isFinite(t)) return new Date(t);
  }
  return new Date();
}

/** Header the DEV panel sends to see the agenda and table screens before their reveal date. */
export const DEV_PREVIEW_REVEAL_HEADER = 'x-dev-preview-reveal';

export const previewReveal = (req: Request): boolean =>
  isDevMode() && req.headers[DEV_PREVIEW_REVEAL_HEADER] === '1';
