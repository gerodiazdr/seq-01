/** Formatos de texto para la UI (fechas relativas y tamaños), en español. */

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const hhmm = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

/** `recién`, `hace 5 min`, `hoy 14:02`, `ayer 23:40`, `14 dic`, `14 dic 2025`. */
export function relativeDate(ts: number, now = Date.now()): string {
  const diff = now - ts;
  if (diff < 60_000) return 'recién';
  if (diff < 3_600_000) return `hace ${Math.floor(diff / 60_000)} min`;
  const d = new Date(ts);
  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (ts >= startOfToday) return `hoy ${hhmm(d)}`;
  if (ts >= startOfToday - 86_400_000) return `ayer ${hhmm(d)}`;
  const date = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === today.getFullYear() ? date : `${date} ${d.getFullYear()}`;
}

/** `850 KB`, `4,2 MB`, `1,1 GB` (coma decimal). */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1).replace('.', ',')} MB`;
  return `${(mb / 1024).toFixed(1).replace('.', ',')} GB`;
}
