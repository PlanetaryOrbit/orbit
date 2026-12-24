import { DocsPageShell, DocsPageHeader, DocsPanel, DocsEmptyState } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { workspacestate } from '@/state';
import { getConfig } from '@/utils/configEngine';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
import {
  IconClipboardList,
  IconClock,
  IconCheck,
  IconX,
  IconArrowRight,
} from '@tabler/icons-react';
import axios from 'axios';
import { InferGetServerSidePropsType } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useRecoilValue } from 'recoil';

export const getServerSideProps = withPermissionCheckSsr(async ({ params }) => {
  const workspaceGroupId = parseInt(params?.id as string);
  const cfg = await getConfig('applications', workspaceGroupId);
  const enabled = !!(cfg as any)?.enabled;
  if (!enabled) return { notFound: true };
  return { props: {} };
});

type Props = InferGetServerSidePropsType<typeof getServerSideProps>;

const ApplicationsHome: pageWithLayout<Props> = () => {
  const router = useRouter();
  const workspace = useRecoilValue(workspacestate);
  const wid = String(router.query.id || workspace.groupId);
  const [positions, setPositions] = useState<any[]>([]);
  const [mine, setMine] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'open' | 'mine'>('open');

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.tab === 'mine') setTab('mine');
  }, [router.isReady, router.query.tab]);

  const canReview =
    workspace.yourPermission?.includes('applications.view') ||
    workspace.yourPermission?.includes('applications.review') ||
    workspace.yourPermission?.includes('applications.manage') ||
    workspace.yourPermission?.includes('admin');
  const canManage =
    workspace.yourPermission?.includes('applications.manage') ||
    workspace.yourPermission?.includes('admin');

  useEffect(() => {
    if (!router.isReady) return;
    let mounted = true;
    setLoading(true);
    Promise.all([
      axios.get(`/api/workspace/${wid}/applications/list`).then((r) => r.data.positions || []),
      axios.get(`/api/workspace/${wid}/applications/mine`).then((r) => r.data.applications || []),
    ])
      .then(([p, m]) => {
        if (!mounted) return;
        setPositions(p);
        setMine(m);
      })
      .catch((e) => {
        toast.error(e?.response?.data?.error || 'Failed to load applications');
      })
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, [router.isReady, wid]);

  const withdraw = async (id: string) => {
    try {
      await axios.post(`/api/workspace/${wid}/applications/withdraw`, { id });
      setMine((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'withdrawn' } : a)));
      toast.success('Application withdrawn');
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to withdraw');
    }
  };

  const tabBtn = (active: boolean) =>
    `inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
      active
        ? 'bg-primary text-white hover:bg-primary/90'
        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10'
    }`;

  const secondaryBtn =
    'inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-transparent dark:text-zinc-200 dark:hover:bg-zinc-800';
  const primaryBtn =
    'inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90 disabled:opacity-50';

  return (
    <DocsPageShell className='max-w-5xl'>
      <DocsPageHeader
        title='Applications'
        subtitle='Apply for open positions in this workspace and track your submissions.'
        action={
          canReview || canManage ? (
            <div className='flex gap-2 flex-wrap'>
              {canReview && (
                <Link
                  href={`/workspace/${wid}/applications/manage`}
                  className='inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10'
                >
                  Review queue
                </Link>
              )}
              {canManage && (
                <Link
                  href={`/workspace/${wid}/applications/manage/positions`}
                  className={primaryBtn}
                >
                  Manage positions
                </Link>
              )}
            </div>
          ) : undefined
        }
      />

      <div className='space-y-5'>
        <div className='flex gap-2 flex-wrap'>
          <button
            onClick={() => setTab('open')}
            className={tabBtn(tab === 'open')}
          >
            Open positions
          </button>
          <button
            onClick={() => setTab('mine')}
            className={tabBtn(tab === 'mine')}
          >
            My applications
          </button>
        </div>

        {loading ? (
          <DocsPanel className='p-8 text-sm text-zinc-500 dark:text-zinc-400'>Loading…</DocsPanel>
        ) : tab === 'open' ? (
          <div className='grid gap-4'>
            {positions.length === 0 ? (
              <DocsEmptyState
                icon={IconClipboardList}
                title='No open positions'
                description='There are no open positions right now. Check back later.'
              />
            ) : (
              positions.map((p) => (
                <DocsPanel
                  key={p.id}
                  className='p-5 sm:p-6'
                >
                  <div className='flex items-start justify-between gap-4 flex-col sm:flex-row'>
                    <div className='min-w-0 flex-1'>
                      <div className='flex items-center gap-2'>
                        <h2 className='text-base font-semibold text-zinc-900 dark:text-white'>
                          {p.title}
                        </h2>
                        <div className='px-2 py-0.5 rounded-xl bg-primary/20 text-primary text-[11px] uppercase flex justify-center items-center'>
                          OPEN
                        </div>
                      </div>
                      {p.department && (
                        <p className='text-xs text-zinc-500 dark:text-zinc-400 mt-0.5'>
                          Department: {p.department}
                        </p>
                      )}
                      {p.description && (
                        <p className='text-sm text-zinc-600 dark:text-zinc-300 mt-2 whitespace-pre-wrap'>
                          {p.description}
                        </p>
                      )}
                      {p.requirements && (
                        <div className='mt-3'>
                          <p className='text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500'>
                            Requirements
                          </p>
                          <p className='text-sm text-zinc-600 dark:text-zinc-300 mt-1 whitespace-pre-wrap'>
                            {p.requirements}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className='shrink-0 self-start'>
                      {p.eligibility?.eligible ? (
                        <Link
                          href={`/workspace/${wid}/applications/apply/${p.id}`}
                          className={primaryBtn}
                        >
                          Apply{' '}
                          <IconArrowRight
                            size={16}
                            className='ml-1.5'
                          />
                        </Link>
                      ) : (
                        <span className='inline-flex items-center justify-center rounded-xl bg-zinc-100 dark:bg-white/5 px-3.5 py-2 text-sm font-medium text-zinc-500 dark:text-zinc-400'>
                          Not eligible
                        </span>
                      )}
                    </div>
                  </div>
                  {!p.eligibility?.eligible && p.eligibility?.reasons?.length > 0 && (
                    <div className='mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-3.5 py-3'>
                      <p className='text-xs font-medium text-amber-800 dark:text-amber-300 mb-1'>
                        Why you can&apos;t apply
                      </p>
                      <ul className='text-xs text-amber-700 dark:text-amber-400 list-disc pl-4 space-y-0.5'>
                        {p.eligibility.reasons.map((r: string, i: number) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </DocsPanel>
              ))
            )}
          </div>
        ) : (
          <div className='grid gap-3'>
            {mine.length === 0 ? (
              <DocsEmptyState
                icon={IconClipboardList}
                title='No applications yet'
                description="You haven't submitted any applications in this workspace."
                action={
                  <button
                    onClick={() => setTab('open')}
                    className={primaryBtn}
                  >
                    Browse positions
                  </button>
                }
              />
            ) : (
              mine.map((a) => (
                <DocsPanel
                  key={a.id}
                  className='p-4 sm:p-5'
                >
                  <div className='flex items-start justify-between gap-4 flex-col sm:flex-row'>
                    <div className='min-w-0'>
                      <p className='text-sm font-semibold text-zinc-900 dark:text-white'>
                        {a.position?.title || 'Unknown position'}
                      </p>
                      <p className='text-xs text-zinc-500 dark:text-zinc-400 mt-1'>
                        Submitted {new Date(a.createdAt).toLocaleString()}
                      </p>
                      {a.decisionReason && (
                        <p className='text-sm text-zinc-600 dark:text-zinc-300 mt-2'>
                          <span className='font-medium text-zinc-800 dark:text-zinc-200'>
                            Decision:
                          </span>{' '}
                          {a.decisionReason}
                        </p>
                      )}
                    </div>
                    <div className='flex items-center gap-2 shrink-0'>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                          a.status === 'pending'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                            : a.status === 'accepted'
                              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
                              : a.status === 'denied'
                                ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
                                : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                        }`}
                      >
                        {a.status === 'pending' ? (
                          <IconClock size={14} />
                        ) : a.status === 'accepted' ? (
                          <IconCheck size={14} />
                        ) : (
                          <IconX size={14} />
                        )}
                        {a.status}
                      </span>
                      {a.status === 'pending' && (
                        <button
                          onClick={() => withdraw(a.id)}
                          className='inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-transparent dark:text-zinc-200 dark:hover:bg-zinc-800'
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                </DocsPanel>
              ))
            )}
          </div>
        )}
      </div>
    </DocsPageShell>
  );
};

ApplicationsHome.layout = workspace;
export default ApplicationsHome;
