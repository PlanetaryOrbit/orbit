import { IconCheck, IconMail, IconTrash } from '@tabler/icons-react';
import axios from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';

import {
  AccountPanel,
  AccountPanelHeader,
  accountInputClass,
  accountPrimaryButtonClass,
  accountSecondaryButtonClass,
} from './shell';

type EmailState = {
  email: string | null;
  verified: boolean;
  pendingEmail: string | null;
};

const EMPTY: EmailState = { email: null, verified: false, pendingEmail: null };

export default function EmailPanel() {
  const [state, setState] = useState<EmailState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | 'remove' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await axios.get<EmailState & { success: boolean }>('/api/user/email');
      setState({
        email: data.email ?? null,
        verified: Boolean(data.verified),
        pendingEmail: data.pendingEmail ?? null,
      });
    } catch {
      toast.error('Failed to load your email settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const requestCode = async () => {
    if (!address.trim()) {
      toast.error('Enter an email address first');
      return;
    }

    setBusy('send');
    const id = toast.loading('Sending verification code…');
    try {
      await axios.post('/api/user/email', { email: address.trim() });
      toast.success('Check your inbox for the 6-digit code', { id });
      setCode('');
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to send the code', { id });
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    if (!/^\d{6}$/.test(code.trim())) {
      toast.error('Enter the 6-digit code');
      return;
    }

    setBusy('verify');
    const id = toast.loading('Verifying…');
    try {
      await axios.put('/api/user/email', { code: code.trim() });
      toast.success('Email verified', { id });
      setAddress('');
      setCode('');
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to verify the code', { id });
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('remove');
    const id = toast.loading('Removing email…');
    try {
      await axios.delete('/api/user/email');
      toast.success('Email removed', { id });
      setAddress('');
      setCode('');
      await load();
    } catch (error: any) {
      toast.error(error?.response?.data?.error ?? 'Failed to remove your email', { id });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className='space-y-5'>
      <AccountPanel className='overflow-hidden'>
        <AccountPanelHeader
          title='Email address'
          description='Used for password resets, sign-in alerts, leave-of-absence updates and rank changes.'
        />

        <div className='space-y-5 px-5 py-5 sm:px-6'>
          <div className='flex flex-wrap items-center gap-3'>
            <div className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'>
              <IconMail
                className='h-5 w-5'
                stroke={1.5}
              />
            </div>
            <div className='min-w-0 flex-1'>
              {loading ? (
                <p className='text-sm text-zinc-400'>Loading…</p>
              ) : state.email ? (
                <>
                  <p className='truncate text-sm font-medium text-zinc-900 dark:text-white'>
                    {state.email}
                  </p>
                  <p className='mt-0.5 text-xs text-zinc-500 dark:text-zinc-400'>
                    {state.verified ? 'Verified' : 'Not verified yet'}
                  </p>
                </>
              ) : (
                <>
                  <p className='text-sm font-medium text-zinc-900 dark:text-white'>
                    No email set
                  </p>
                  <p className='mt-0.5 text-xs text-zinc-500 dark:text-zinc-400'>
                    Roblox does not share email addresses, so add one manually.
                  </p>
                </>
              )}
            </div>
            {state.email ? (
              <button
                type='button'
                onClick={() => void remove()}
                disabled={busy !== null}
                className='inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-zinc-200 disabled:opacity-50 dark:bg-zinc-800 dark:text-red-400 dark:hover:bg-zinc-700'
              >
                <IconTrash
                  className='h-4 w-4'
                  stroke={1.75}
                />
                Remove
              </button>
            ) : null}
          </div>

          {state.pendingEmail ? (
            <div className='rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-700 dark:bg-zinc-950/40'>
              <p className='text-sm font-medium text-zinc-900 dark:text-white'>
                Confirm {state.pendingEmail}
              </p>
              <p className='mt-0.5 text-xs text-zinc-500 dark:text-zinc-400'>
                We sent a 6-digit code to that address. It expires in 15 minutes.
              </p>
              <div className='mt-3 flex flex-col gap-2 sm:flex-row'>
                <input
                  inputMode='numeric'
                  autoComplete='one-time-code'
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                  placeholder='123456'
                  className={`${accountInputClass} tracking-[0.3em] sm:max-w-[160px]`}
                />
                <button
                  type='button'
                  onClick={() => void verify()}
                  disabled={busy !== null}
                  className={accountPrimaryButtonClass}
                >
                  <IconCheck
                    className='h-4 w-4'
                    stroke={2}
                  />
                  Verify
                </button>
              </div>
            </div>
          ) : null}

          <div className='border-t border-zinc-100 pt-4 dark:border-zinc-800'>
            <label className='mb-1.5 block text-xs font-medium text-zinc-500 dark:text-zinc-400'>
              {state.email ? 'Change email address' : 'Add an email address'}
            </label>
            <div className='flex flex-col gap-2 sm:flex-row'>
              <input
                type='email'
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder='you@example.com'
                autoComplete='email'
                className={accountInputClass}
              />
              <button
                type='button'
                onClick={() => void requestCode()}
                disabled={busy !== null}
                className={accountSecondaryButtonClass}
              >
                {busy === 'send' ? 'Sending…' : 'Send code'}
              </button>
            </div>
          </div>
        </div>
      </AccountPanel>
    </div>
  );
}
