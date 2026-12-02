import type { mailMessage } from '@prisma/client';

import { extractAddress } from './address';
import type { MailboxPeer } from './avatars';
import { peerForAddresses } from './avatars';
import type { MailAttachment, MailDetail, MailDirection, MailSummary } from './types';

const PREVIEW_LENGTH = 140;

function asList<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function previewOf(text: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, PREVIEW_LENGTH);
}

function peerFields(peer: MailboxPeer | null) {
  return {
    avatarUrl: peer?.avatarUrl ?? null,
    peerName: peer?.username ?? null,
  };
}

export function toSummary(row: mailMessage, peer: MailboxPeer | null = null): MailSummary {
  return {
    id: row.id,
    direction: row.direction as MailDirection,
    from: row.fromAddress,
    to: asList<string>(row.toAddresses),
    subject: row.subject,
    preview: previewOf(row.text),
    read: row.read,
    hasAttachments: asList(row.attachments).length > 0,
    createdAt: row.createdAt.toISOString(),
    ...peerFields(peer),
  };
}

export function toDetail(row: mailMessage, peer: MailboxPeer | null = null): MailDetail {
  return {
    ...toSummary(row, peer),
    cc: asList<string>(row.ccAddresses),
    text: row.text,
    html: row.html,
    attachments: asList<MailAttachment>(row.attachments),
  };
}

export function peerAddressesForRow(row: mailMessage): string[] {
  if (row.direction === 'inbound') return [row.fromAddress];
  return asList<string>(row.toAddresses);
}

export function summariesWithPeers(
  rows: mailMessage[],
  peers: Map<string, MailboxPeer>,
): MailSummary[] {
  return rows.map((row) => toSummary(row, peerForAddresses(peers, peerAddressesForRow(row))));
}

export function detailWithPeer(row: mailMessage, peers: Map<string, MailboxPeer>): MailDetail {
  return toDetail(row, peerForAddresses(peers, peerAddressesForRow(row)));
}

export function collectPeerAddresses(rows: mailMessage[]): string[] {
  return rows.flatMap(peerAddressesForRow).map(extractAddress);
}
