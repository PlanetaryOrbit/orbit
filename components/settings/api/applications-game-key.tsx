'use client';

import { workspacestate } from '@/state';
import { FC } from '@/types/settingsComponent';
import { IconKey, IconCopy, IconRefresh, IconTrash } from '@tabler/icons-react';
import axios from 'axios';
import { useEffect, useState } from 'react';
import type toast from 'react-hot-toast';
import { useRecoilValue } from 'recoil';

type props = {
  triggerToast: typeof toast;
};

export const ApplicationsGameKey: FC<props> = ({ triggerToast }) => {
  const workspace = useRecoilValue(workspacestate);
  const wid = workspace.groupId;
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const load = async () => {
    if (!wid) return;
    setLoading(true);
    try {
      const r = await axios.get(`/api/workspace/${wid}/applications/settings`);
      setSettings(r.data.settings);
    } catch (e: any) {
      // don't spam toast on permission/load issues in settings page; show inline state
      setSettings(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [wid]); // eslint-disable-line

  const rotateKey = async () => {
    if (
      !confirm(
        'Generate a new Applications game API key? The old key will stop working immediately.',
      )
    )
      return;
    setWorking(true);
    try {
      const r = await axios.post(`/api/workspace/${wid}/applications/settings`, {
        action: 'rotate_api_key',
      });
      setSettings(r.data.settings);
      setNewKey(r.data.key);
      triggerToast.success('Applications API key generated');
    } catch (e: any) {
      triggerToast.error(e?.response?.data?.error || 'Failed to generate key');
    } finally {
      setWorking(false);
    }
  };

  const revokeKey = async () => {
    if (
      !confirm(
        'Revoke the Applications game API key? External game integrations will stop working.',
      )
    )
      return;
    setWorking(true);
    try {
      const r = await axios.post(`/api/workspace/${wid}/applications/settings`, {
        action: 'revoke_api_key',
      });
      setSettings(r.data.settings);
      setNewKey(null);
      triggerToast.success('Applications API key revoked');
    } catch (e: any) {
      triggerToast.error(e?.response?.data?.error || 'Failed to revoke key');
    } finally {
      setWorking(false);
    }
  };

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
    triggerToast.success('Copied to clipboard');
  };

  return (
    <div>
      <div className='flex justify-between items-start gap-4 mb-6'>
        <div>
          <h3 className='text-lg font-medium text-zinc-900 dark:text-white'>
            Applications game API key
          </h3>
          <p className='text-sm text-zinc-500 dark:text-zinc-400 mt-1'>
            Use this key from a Roblox game server to access the Applications Center public API
            (list positions, check eligibility, submit applications). Keep it secret.
          </p>
        </div>
        <div className='flex items-center gap-2 shrink-0'>
          {settings?.publicApiKeyConfigured && (
            <button
              onClick={revokeKey}
              disabled={working}
              className='flex items-center gap-2 px-3 py-2 border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors disabled:opacity-50 text-sm'
            >
              <IconTrash size={16} />
              Revoke
            </button>
          )}
          <button
            onClick={rotateKey}
            disabled={working || loading}
            className='inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90 disabled:opacity-50'
          >
            {settings?.publicApiKeyConfigured ? <IconRefresh size={16} /> : <IconPlusIcon />}
            {settings?.publicApiKeyConfigured ? 'Rotate key' : 'Generate key'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className='text-sm text-zinc-500 dark:text-zinc-400'>Loading…</div>
      ) : !settings ? (
        <div className='text-sm text-zinc-500 dark:text-zinc-400'>
          Unable to load Applications settings.
        </div>
      ) : (
        <div className='space-y-4'>
          <div className='rounded-xl bg-zinc-50 dark:bg-zinc-800/40 p-4'>
            <div className='flex items-center gap-3 mb-2'>
              <div className='p-2 bg-primary/10 rounded-lg'>
                <IconKey
                  size={18}
                  className='text-primary'
                />
              </div>
              <div>
                <p className='text-sm font-medium text-zinc-900 dark:text-white'>
                  Status:{' '}
                  {settings.publicApiKeyConfigured ? (
                    <span className='text-green-600 dark:text-green-400'>Configured</span>
                  ) : (
                    <span className='text-zinc-500 dark:text-zinc-400'>Not configured</span>
                  )}
                </p>
                <p className='text-xs text-zinc-500 dark:text-zinc-400 mt-0.5'>
                  {settings.publicApiKeyPrefix ? (
                    <>
                      Key prefix:{' '}
                      <code className='px-1 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700'>
                        {settings.publicApiKeyPrefix}…
                      </code>
                    </>
                  ) : (
                    'Generate a key to enable Roblox game integrations for Applications.'
                  )}
                </p>
              </div>
            </div>
            <div className='flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 mt-3'>
              {settings.publicApiKeyCreatedAt && (
                <span>Created {new Date(settings.publicApiKeyCreatedAt).toLocaleString()}</span>
              )}
              {settings.publicApiKeyLastUsedAt && (
                <span>Last used {new Date(settings.publicApiKeyLastUsedAt).toLocaleString()}</span>
              )}
            </div>
          </div>

          {newKey && (
            <div className='rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 p-4'>
              <p className='text-sm font-medium text-amber-800 dark:text-amber-300'>
                Copy this key now — it will not be shown again.
              </p>
              <div className='mt-2 flex items-center gap-2'>
                <code className='flex-1 text-xs break-all text-amber-900 dark:text-amber-200 bg-amber-100/70 dark:bg-amber-900/30 px-2 py-2 rounded'>
                  {newKey}
                </code>
                <button
                  onClick={() => copy(newKey)}
                  className='inline-flex items-center justify-center rounded-xl p-2 text-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors'
                  title='Copy'
                >
                  <IconCopy size={18} />
                </button>
              </div>
            </div>
          )}

          <p className='text-xs text-zinc-500 dark:text-zinc-400'>
            This key is separate from the main Orbit Public API keys. It only grants access to the
            Applications Center public endpoints.
          </p>
        </div>
      )}
    </div>
  );
};

function IconPlusIcon() {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      width='16'
      height='16'
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
    >
      <path d='M12 5v14' />
      <path d='M5 12h14' />
    </svg>
  );
}

ApplicationsGameKey.title = 'Applications game API';
ApplicationsGameKey.isAboveOthers = false;

export default ApplicationsGameKey;
