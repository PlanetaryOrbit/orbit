import { extractAddress, isValidAddress } from './address';

const MAX_ADDRESS_LENGTH = 254;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function textToHtml(text: string): string {
  const escaped = text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);
  return `<div>${escaped.replace(/\r?\n/g, '<br>')}</div>`;
}

export function parseRecipients(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;

  const addresses = value.map((entry) => (typeof entry === 'string' ? extractAddress(entry) : ''));
  const valid = addresses.every(
    (address) => address.length <= MAX_ADDRESS_LENGTH && isValidAddress(address),
  );

  return valid ? Array.from(new Set(addresses)) : null;
}

export function threadingHeaders(parentMessageId: string | null): Record<string, string> {
  return parentMessageId ? { 'In-Reply-To': parentMessageId, References: parentMessageId } : {};
}

export function replySubject(subject: string): string {
  return /^re:/i.test(subject) ? subject : `Re: ${subject}`;
}
