import { JiraUser } from './types';

export function duration(seconds: number | null | undefined): string {
  if (!seconds) {
    return '';
  }
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ') || '0m';
}

/** Parses "1h 30m", "45m", "1.5h" or a bare number of hours. Returns seconds, or null if invalid. */
export function parseDuration(text: string): number | null {
  const input = text.trim().toLowerCase().replace(/,/g, '.');
  if (/^\d+(\.\d+)?$/.test(input)) {
    return Math.round(Number(input) * 3600) || null;
  }
  if (!/^(\s*\d+(\.\d+)?\s*[wdhm])+$/.test(input)) {
    return null;
  }
  // Jira's defaults: 1 week = 5 days, 1 day = 8 hours.
  const unit: Record<string, number> = { w: 144000, d: 28800, h: 3600, m: 60 };
  let total = 0;
  for (const [, value, , key] of input.matchAll(/(\d+(\.\d+)?)\s*([wdhm])/g)) {
    total += Number(value) * unit[key];
  }
  return Math.round(total) || null;
}

/** Local calendar day as `yyyy-MM-dd`. */
export function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function weekStart(date: Date): Date {
  const start = addDays(date, -((date.getDay() + 6) % 7));
  start.setHours(0, 0, 0, 0);
  return start;
}

/** The timestamp format Jira expects when logging work: `yyyy-MM-ddTHH:mm:ss.000+HHMM`. */
export function jiraTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${isoDay(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.000` +
    `${sign}${pad(Math.floor(abs / 60))}${pad(abs % 60)}`
  );
}

export function userId(user: JiraUser | null | undefined): string {
  return user?.accountId ?? user?.name ?? user?.key ?? '';
}

/** Readable text for any field value, including custom fields of unknown shape. */
export function fieldText(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  if (Array.isArray(value)) {
    return value.map(fieldText).filter(Boolean).join(', ');
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const label = record['displayName'] ?? record['name'] ?? record['value'] ?? record['key'];
    if (label !== undefined) {
      return record['child'] ? `${label} / ${fieldText(record['child'])}` : String(label);
    }
    return JSON.stringify(value);
  }
  // Self-hosted Jira returns sprints as "com.atlassian...Sprint@1[id=1,...,name=Sprint 1,...]".
  const sprint = /Sprint@\w+\[.*?\bname=([^,\]]+)/.exec(String(value));
  return sprint ? sprint[1] : String(value);
}
