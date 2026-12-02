'use client';

import { IconLoader2, IconSearch } from '@tabler/icons-react';
import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';

import { hintClass, inputClass, secondaryButtonClass } from './fieldStyles';

type MailboxRow = {
  userId: string;
  username: string;
  picture: string | null;
  address: string | null;
  suspended: boolean;
};

export default function MailboxDirectory({ enabled }: { enabled: boolean }) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [mailboxes, setMailboxes] = useState<MailboxRow[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    if (!enabled) {
      setMailboxes([]);
      return;
    }

    setLoading(true);
    try {
      const { data } = await axios.get('/api/admin/mailboxes', {
        params: debouncedQuery ? { q: debouncedQuery } : undefined,
      });
      setMailboxes(Array.isArray(data.mailboxes) ? data.mailboxes : []);
    } catch (error) {
      console.error('Failed to load mailboxes:', error);
      toast.error('Failed to load mailboxes');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  const setSuspended = async (mailbox: MailboxRow, suspended: boolean) => {
    setSavingId(mailbox.userId);
    try {
      const { data } = await axios.patch('/api/admin/mailboxes', {
        userId: mailbox.userId,
        suspended,
      });
      const next = data.mailbox as MailboxRow | undefined;
      setMailboxes((prev) =>
        prev.map((row) =>
          row.userId === mailbox.userId
            ? {
                ...row,
                suspended: next?.suspended ?? suspended,
                address: next?.address ?? row.address,
              }
            : row,
        ),
      );
      toast.success(suspended ? 'Mailbox suspended' : 'Mailbox restored');
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Could not update mailbox');
    } finally {
      setSavingId(null);
    }
  };

  if (!enabled) return null;

  return (
    <div className='space-y-3 pt-1'>
      <div>
        <h4 className='text-sm font-semibold text-zinc-900 dark:text-white'>Mailbox access</h4>
        <p className='mt-1 text-xs text-zinc-500 dark:text-zinc-400'>
          Suspend a mailbox to block send and receive for that person without removing their role
          permission.
        </p>
      </div>

      <div className='relative'>
        <IconSearch
          className='pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400'
          stroke={1.75}
        />
        <input
          type='search'
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='Search by username'
          className={`${inputClass} pl-9`}
        />
      </div>

      <div className='overflow-hidden rounded-xl bg-zinc-50/80 dark:bg-white/5'>
        {loading ? (
          <div className='flex items-center justify-center gap-2 px-4 py-8 text-sm text-zinc-500'>
            <IconLoader2
              className='h-4 w-4 animate-spin'
              stroke={1.75}
            />
            Loading mailboxes…
          </div>
        ) : mailboxes.length === 0 ? (
          <p className='px-4 py-8 text-center text-sm text-zinc-500'>
            {debouncedQuery ? 'No matching mailboxes.' : 'No eligible mailboxes yet.'}
          </p>
        ) : (
          <ul className='divide-y divide-zinc-100/80 dark:divide-white/5'>
            {mailboxes.map((mailbox) => {
              const busy = savingId === mailbox.userId;
              return (
                <li
                  key={mailbox.userId}
                  className='flex items-center gap-3 px-3 py-2.5'
                >
                  <div className='h-8 w-8 shrink-0 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700'>
                    <img
                      src={mailbox.picture || `/api/user/${mailbox.userId}/avatar`}
                      alt=''
                      className='h-full w-full object-cover'
                    />
                  </div>
                  <div className='min-w-0 flex-1'>
                    <p className='truncate text-sm font-medium text-zinc-900 dark:text-white'>
                      {mailbox.username}
                    </p>
                    <p className='truncate text-xs text-zinc-500 dark:text-zinc-400'>
                      {mailbox.address || 'No address'}
                      {mailbox.suspended ? ' · Suspended' : ''}
                    </p>
                  </div>
                  <button
                    type='button'
                    disabled={busy}
                    onClick={() => void setSuspended(mailbox, !mailbox.suspended)}
                    className={
                      mailbox.suspended
                        ? secondaryButtonClass
                        : 'inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-red-500/10 px-3 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-500/15 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-500/20'
                    }
                  >
                    {busy ? (
                      <IconLoader2
                        className='h-4 w-4 animate-spin'
                        stroke={1.75}
                      />
                    ) : null}
                    {mailbox.suspended ? 'Restore' : 'Suspend'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className={hintClass}>
        Suspended mailboxes stop inbound delivery and block the Mail app for that user.
      </p>
    </div>
  );
}
