const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function num(value: number | null | undefined, digits = 0): string {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(value);
}

export function money(amount: number | null | undefined, currency = 'RWF'): string {
  if (amount == null) return 'Request quotes';
  if (amount < 0) return `−${money(-amount, currency)}`;
  if (currency === 'RWF') return `RWF ${num(amount)}`;
  return `${currency} ${nf.format(amount)}`;
}

export function compact(value: number | null | undefined): string {
  if (value == null) return '—';
  if (Math.abs(value) >= 1_000_000) return `${nf.format(value / 1_000_000)}m`;
  if (Math.abs(value) >= 10_000) return `${Math.round(value / 1000)}k`;
  return num(value);
}

export function weight(kg: number | null | undefined): string {
  if (kg == null) return '—';
  if (kg >= 1000) return `${num(kg / 1000, 2)} t`;
  return `${num(kg)} kg`;
}

export function unitLabel(unit?: string | null, quantity?: number | null): string {
  if (!unit) return '';
  const plural = quantity != null && quantity !== 1;
  const map: Record<string, [string, string]> = {
    kg: ['kg', 'kg'], tonne: ['tonne', 'tonnes'], piece: ['piece', 'pieces'],
    litre: ['litre', 'litres'], metre: ['metre', 'metres'], bale: ['bale', 'bales'],
  };
  return map[unit]?.[plural ? 1 : 0] || unit;
}

export function date(value?: string | null, opts: Intl.DateTimeFormatOptions = {}): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', ...opts });
}

export function dateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(value?: string | null): string {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return date(value);
}

export function monthLabel(period: string): string {
  const [y, m] = period.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

export function titleCase(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
