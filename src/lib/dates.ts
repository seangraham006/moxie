const pad = (n: number) => String(n).padStart(2, '0');

export function formatDateTime(at: string | Date): string {
  return new Date(at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Local time as "YYYY-MM-DD HH:mm", the format used by the edit forms. */
export function toInputString(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseInputString(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const date = new Date(y, mo - 1, d, h, mi);
  const valid =
    date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d &&
    date.getHours() === h && date.getMinutes() === mi;
  return valid ? date : null;
}

export function formatNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

const DAY = 86_400_000;

/** Local midnight at the start of the day containing `at`. */
export function startOfDay(at: Date | number = Date.now()): Date {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "14:05" (or "2:05 PM", following the device's locale). */
export function formatTime(at: string | number | Date): string {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** "Today", "Yesterday", or a short date such as "Mon 3 Dec". */
export function dayLabel(at: string | number | Date, now: number = Date.now()): string {
  const days = Math.round((startOfDay(now).getTime() - startOfDay(new Date(at)).getTime()) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "just now", "25 min ago", "2 h ago", "3 days ago". */
export function relativeTime(at: string | number | Date, now: number = Date.now()): string {
  const minutes = Math.round((now - new Date(at).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

/** An activity amount for display, e.g. "5 km", "3 / 5", "90 min". */
export function formatAmount(value: number, unit: string): string {
  return unit === 'scale' ? `${formatNumber(value)} / 5` : `${formatNumber(value)} ${unit}`;
}
