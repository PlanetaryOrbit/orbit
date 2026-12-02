const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysAgo(iso: string): number {
  return Math.round((startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY_MS);
}

export function senderName(address: string): string {
  const bracketed = address.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const name = bracketed?.[1].trim();
  return name || bracketed?.[2] || address;
}

export function senderEmail(address: string): string | null {
  return address.match(/<([^>]+)>/)?.[1] ?? null;
}

export function recipientSummary(recipients: string[]): string {
  if (recipients.length === 0) return 'No recipient';
  const extra = recipients.length - 1;
  return extra > 0 ? `${recipients[0]} +${extra}` : recipients[0];
}

export function formatListTime(iso: string): string {
  const date = new Date(iso);
  const days = daysAgo(iso);

  if (days <= 0) return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: 'short' });

  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(!sameYear && { year: 'numeric' }),
  });
}

export function groupLabel(iso: string): string {
  const days = daysAgo(iso);

  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';

  return new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatFullTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function splitAddresses(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((address) => address.trim().toLowerCase())
    .filter(Boolean);
}
