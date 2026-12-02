const RESERVED_LOCAL_PARTS = new Set([
  'abuse',
  'admin',
  'administrator',
  'billing',
  'contact',
  'help',
  'hostmaster',
  'info',
  'mail',
  'mailer-daemon',
  'no-reply',
  'noreply',
  'orbit',
  'planetary',
  'postmaster',
  'root',
  'security',
  'support',
  'webmaster',
]);

const DOMAIN_PATTERN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const ADDRESS_PATTERN = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

export function normalizeDomain(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const domain = value.trim().replace(/^@/, '').toLowerCase();
  return DOMAIN_PATTERN.test(domain) ? domain : null;
}

export function isReservedLocalPart(localPart: string): boolean {
  return RESERVED_LOCAL_PARTS.has(localPart.toLowerCase());
}

export function addressFor(username: string, domain: string): string | null {
  const localPart = username.toLowerCase();
  return isReservedLocalPart(localPart) ? null : `${localPart}@${domain}`;
}

export function extractAddress(value: string): string {
  const bracketed = value.match(/<([^>]+)>/);
  return (bracketed ? bracketed[1] : value).trim().toLowerCase();
}

export function isValidAddress(value: string): boolean {
  return ADDRESS_PATTERN.test(value);
}

export function localPartOnDomain(address: string, domain: string): string | null {
  const [localPart, host, ...rest] = extractAddress(address).split('@');
  return localPart && host === domain && rest.length === 0 ? localPart : null;
}
