import Button from '@/components/button';
import { DocsPageShell, DocsPageHeader, DocsPanel, DocsPanelHeader } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
import { IconSettings, IconWebhook, IconShieldCheck } from '@tabler/icons-react';
import axios from 'axios';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

export const getServerSideProps = withPermissionCheckSsr(
  async () => ({ props: {} }),
  ['applications.manage'],
);

const ApplicationsSettingsPage: pageWithLayout = () => {
  const router = useRouter();
  const wid = String(router.query.id || '');
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!wid) return;
    setLoading(true);
    try {
      const r = await axios.get(`/api/workspace/${wid}/applications/settings`);
      setSettings(r.data.settings);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, wid]); // eslint-disable-line

  const save = async () => {
    setSaving(true);
    try {
      const r = await axios.patch(`/api/workspace/${wid}/applications/settings`, settings);
      setSettings(r.data.settings);
      toast.success('Settings saved');
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DocsPageShell>
        <DocsPageHeader
          title='Application settings'
          subtitle='Configure application behavior for this workspace.'
          backHref={`/workspace/${wid}/applications/manage`}
        />
        <DocsPanel className='p-6 text-sm text-zinc-500 dark:text-zinc-400'>Loading…</DocsPanel>
      </DocsPageShell>
    );
  }

  return (
    <DocsPageShell>
      <DocsPageHeader
        title='Application settings'
        subtitle='Configure application behavior. The public game API key is managed in Workspace Settings → Public API.'
        backHref={`/workspace/${wid}/applications/manage`}
        action={
          <button
            onClick={() => router.push(`/workspace/${wid}/settings?t=${btoa('api')}`)}
            className='inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800'
          >
            Open Public API settings
          </button>
        }
      />

      <div className='space-y-4'>
        <DocsPanel className='p-5 sm:p-6'>
          <DocsPanelHeader
            icon={IconSettings}
            title='General'
            hint='Control whether applications are available to members.'
          />
          <div className='space-y-4'>
            <label className='flex items-center justify-between gap-4'>
              <div>
                <p className='text-sm font-medium text-zinc-900 dark:text-white'>
                  Enable applications
                </p>
                <p className='text-xs text-zinc-500 dark:text-zinc-400'>
                  When disabled, applicants cannot submit and public API requests are rejected.
                </p>
              </div>
              <input
                type='checkbox'
                checked={!!settings?.enabled}
                onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                className='h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary'
              />
            </label>
            <label className='flex items-center justify-between gap-4'>
              <div>
                <p className='text-sm font-medium text-zinc-900 dark:text-white'>
                  Auto-rank on accept
                </p>
                <p className='text-xs text-zinc-500 dark:text-zinc-400'>
                  If a position has a target rank, Orbit will attempt to rank the applicant when
                  accepted.
                </p>
              </div>
              <input
                type='checkbox'
                checked={!!settings?.autoRankOnAccept}
                onChange={(e) => setSettings({ ...settings, autoRankOnAccept: e.target.checked })}
                className='h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary'
              />
            </label>
          </div>
        </DocsPanel>

        <DocsPanel className='p-5 sm:p-6'>
          <DocsPanelHeader
            icon={IconShieldCheck}
            title='Application rules'
            hint='Defaults applied to new positions and submission behavior.'
          />
          <div>
            <label className='block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5'>
              Default cooldown days after denial
            </label>
            <input
              type='number'
              min={0}
              value={settings?.defaultCooldownDays ?? 0}
              onChange={(e) =>
                setSettings({ ...settings, defaultCooldownDays: Number(e.target.value || 0) })
              }
              className='w-full max-w-xs px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
            />
            <p className='text-xs text-zinc-500 dark:text-zinc-400 mt-1.5'>
              Used as a default for new positions (positions can override this).
            </p>
          </div>
        </DocsPanel>

        <DocsPanel className='p-5 sm:p-6'>
          <DocsPanelHeader
            icon={IconWebhook}
            title='Discord notifications'
            hint='Optional webhook for submission and decision notifications.'
          />
          <div>
            <label className='block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5'>
              Discord webhook URL (optional)
            </label>
            <input
              type='url'
              value={settings?.discordWebhookUrl || ''}
              onChange={(e) => setSettings({ ...settings, discordWebhookUrl: e.target.value })}
              placeholder='https://discord.com/api/webhooks/...'
              className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
            />
            <p className='text-xs text-zinc-500 dark:text-zinc-400 mt-1.5'>
              Receives new submission and decision notifications. Leave empty to disable.
            </p>
          </div>
        </DocsPanel>

        <div className='flex items-center justify-end'>
          <Button
            onClick={save}
            disabled={saving}
            workspace
            loading={saving}
          >
            Save settings
          </Button>
        </div>
      </div>
    </DocsPageShell>
  );
};

ApplicationsSettingsPage.layout = workspace;
export default ApplicationsSettingsPage;
