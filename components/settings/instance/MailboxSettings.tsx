'use client';

import { IconCheck, IconCopy } from '@tabler/icons-react';
import { useState, useSyncExternalStore } from 'react';

import { hintClass, inputClass, labelClass } from './fieldStyles';

const subscribeToNothing = () => () => undefined;

const SAVED_SECRET = '••••••••';
const WEBHOOK_PATH = '/api/mail/webhook';
const COPIED_RESET_MS = 1500;

interface MailboxSettingsProps {
  domain: string;
  webhookSecret: string;
  domainDisabled: boolean;
  webhookSecretDisabled: boolean;
  onDomainChange: (value: string) => void;
  onWebhookSecretChange: (value: string) => void;
}

export default function MailboxSettings({
  domain,
  webhookSecret,
  domainDisabled,
  webhookSecretDisabled,
  onDomainChange,
  onWebhookSecretChange,
}: MailboxSettingsProps) {
  const origin = useSyncExternalStore(
    subscribeToNothing,
    () => window.location.origin,
    () => '',
  );
  const [copied, setCopied] = useState(false);

  const webhookUrl = `${origin}${WEBHOOK_PATH}`;
  const savedSecret = webhookSecret === SAVED_SECRET;
  const preview = domain.trim().replace(/^@/, '') || 'your-domain.com';

  const copyWebhookUrl = async () => {
    await navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_RESET_MS);
  };

  return (
    <div className='space-y-4 border-t border-zinc-100 pt-5 dark:border-zinc-800'>
      <div>
        <h4 className='text-sm font-semibold text-zinc-900 dark:text-white'>Member mailboxes</h4>
        <p className='mt-1 text-xs text-zinc-500 dark:text-zinc-400'>
          Give staff an address like{' '}
          <span className='font-medium text-zinc-700 dark:text-zinc-300'>username@{preview}</span>{' '}
          they can send and receive from inside Orbit. Instance owners and workspace admins always
          have one; roles opt in with the “Use mailbox” permission, which is how you limit it to
          certain ranks. Leave the domain empty to turn this off.
        </p>
      </div>

      <div>
        <label className={labelClass}>Mailbox domain</label>
        <input
          type='text'
          value={domain}
          onChange={(event) => onDomainChange(event.target.value)}
          placeholder='mail.your-domain.com'
          disabled={domainDisabled}
          className={inputClass}
        />
        <p className={hintClass}>
          Enable receiving for this domain in Postbound and add its MX record. The API key above
          must have full access.
        </p>
      </div>

      {domain.trim() ? (
        <>
          <div>
            <label className={labelClass}>Webhook signing secret</label>
            <input
              type='password'
              value={webhookSecret}
              onChange={(event) => onWebhookSecretChange(event.target.value)}
              autoComplete='off'
              placeholder={savedSecret ? 'Saved — type to replace' : 'whsec_…'}
              disabled={webhookSecretDisabled}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Webhook URL</label>
            <div className='flex items-center gap-2'>
              <input
                type='text'
                value={webhookUrl}
                readOnly
                className={inputClass}
              />
              <button
                type='button'
                onClick={() => void copyWebhookUrl()}
                className='inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:border-primary/40 hover:text-primary dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-primary/50'
              >
                {copied ? (
                  <IconCheck
                    className='h-4 w-4'
                    stroke={1.5}
                  />
                ) : (
                  <IconCopy
                    className='h-4 w-4'
                    stroke={1.5}
                  />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className={hintClass}>
              Create a webhook in Postbound for the{' '}
              <code className='font-mono'>email.received</code> event pointing here, then paste its
              signing secret above. Messages are kept in Orbit, so they outlive Postbound&apos;s
              retention window.
            </p>
          </div>
        </>
      ) : null}
    </div>
  );
}
