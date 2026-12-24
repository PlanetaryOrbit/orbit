import { DocsPageShell, DocsPageHeader, DocsPanel, DocsEmptyState } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { workspacestate } from '@/state';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
import { IconSearch, IconClock, IconCheck, IconX, IconClipboardList } from '@tabler/icons-react';
import axios from 'axios';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useRecoilValue } from 'recoil';

export const getServerSideProps = withPermissionCheckSsr(
  async () => ({ props: {} }),
  ['applications.view', 'applications.review', 'applications.manage'],
);

const ManageApplications: pageWithLayout = () => {
  const router = useRouter();
  const workspace = useRecoilValue(workspacestate);
  const wid = String(router.query.id || workspace.groupId);
  const [apps, setApps] = useState<any[]>([]);
  const [positions, setPositions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [status, setStatus] = useState('');
  const [positionId, setPositionId] = useState('');
  const [q, setQ] = useState('');

  const canManage =
    workspace.yourPermission?.includes('applications.manage') ||
    workspace.yourPermission?.includes('admin');

  const load = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (positionId) params.set('positionId', positionId);
      if (q) params.set('q', q);
      const [aRes, pRes, sRes] = await Promise.all([
        axios.get(`/api/workspace/${wid}/applications?${params.toString()}`),
        axios.get(`/api/workspace/${wid}/applications/positions`),
        axios.get(`/api/workspace/${wid}/applications/count`),
      ]);
      setApps(aRes.data.applications || []);
      setPositions(pRes.data.positions || []);
      setStats(sRes.data);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, wid]); // eslint-disable-line

  const filtered = apps; // server-filtered

  return (
    <DocsPageShell className='max-w-7xl'>
      <DocsPageHeader
        title='Application review'
        subtitle='Review submissions, leave internal comments, and make decisions.'
        action={
          <div className='flex gap-2 flex-wrap'>
            <Link
              href={`/workspace/${wid}/applications`}
              className='inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800'
            >
              Applicant view
            </Link>
            {canManage && (
              <Link
                href={`/workspace/${wid}/applications/manage/positions`}
                className='inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90'
              >
                Manage positions
              </Link>
            )}
            {canManage && (
              <Link
                href={`/workspace/${wid}/applications/manage/settings`}
                className='inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800'
              >
                Settings
              </Link>
            )}
          </div>
        }
      />
      <div className='space-y-6'>
        <div className='grid grid-cols-2 md:grid-cols-4 gap-3'>
          {[
            { label: 'Pending', value: stats?.pending ?? '—' },
            { label: 'Accepted', value: stats?.accepted ?? '—' },
            { label: 'Denied', value: stats?.denied ?? '—' },
            {
              label: 'Avg review time',
              value: stats?.avgReviewHours != null ? `${stats.avgReviewHours}h` : '—',
            },
          ].map((c) => (
            <div
              key={c.label}
              className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-4'
            >
              <p className='text-xs text-zinc-500'>{c.label}</p>
              <p className='text-2xl font-semibold text-zinc-900 dark:text-white mt-1'>{c.value}</p>
            </div>
          ))}
        </div>
  
        <DocsPanel className='p-4 sm:p-5'>
          <div className='flex flex-wrap gap-3 items-end'>
            <div className='flex-1 min-w-[220px]'>
              <label className='block text-xs text-zinc-500 mb-1'>Search</label>
              <div className='relative'>
                <IconSearch
                  size={16}
                  className='absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400'
                />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder='Username or Roblox ID'
                  className='w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
                />
              </div>
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className='px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              >
                <option value=''>All statuses</option>
                <option value='pending'>Pending</option>
                <option value='accepted'>Accepted</option>
                <option value='denied'>Denied</option>
                <option value='withdrawn'>Withdrawn</option>
              </select>
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Position</label>
              <select
                value={positionId}
                onChange={(e) => setPositionId(e.target.value)}
                className='px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30 min-w-[180px]'
              >
                <option value=''>All positions</option>
                {positions.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                  >
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={load}
              className='inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90'
            >
              Apply filters
            </button>
          </div>
        </DocsPanel>
  
        <DocsPanel className='overflow-hidden'>
          <div className='overflow-x-auto'>
            <table className='min-w-full text-sm'>
              <thead className='bg-zinc-50/80 dark:bg-zinc-800/40 text-zinc-500 dark:text-zinc-400'>
                <tr>
                  <th className='text-left px-4 py-3 text-xs font-medium uppercase tracking-wide'>
                    Applicant
                  </th>
                  <th className='text-left px-4 py-3 text-xs font-medium uppercase tracking-wide'>
                    Position
                  </th>
                  <th className='text-left px-4 py-3 text-xs font-medium uppercase tracking-wide'>
                    Status
                  </th>
                  <th className='text-left px-4 py-3 text-xs font-medium uppercase tracking-wide'>
                    Submitted
                  </th>
                  <th className='text-left px-4 py-3 text-xs font-medium uppercase tracking-wide'>
                    Comments
                  </th>
                  <th className='text-right px-4 py-3 text-xs font-medium uppercase tracking-wide'>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className='px-4 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400'
                    >
                      Loading…
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className='px-4 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400'
                    >
                      No applications found.
                    </td>
                  </tr>
                ) : (
                  filtered.map((a) => (
                    <tr
                      key={a.id}
                      className='border-t border-zinc-100 dark:border-zinc-800'
                    >
                      <td className='px-4 py-3'>
                        <div className='flex items-center gap-3'>
                          <img
                            src={`/api/workspace/${wid}/avatar/${a.applicantRobloxId}`}
                            alt=''
                            className='w-8 h-8 rounded-full bg-zinc-200'
                          />
                          <div>
                            <p className='font-medium text-zinc-900 dark:text-white'>
                              {a.applicantUsername || a.applicantRobloxId}
                            </p>
                            <p className='text-xs text-zinc-500'>{a.applicantRobloxId}</p>
                          </div>
                        </div>
                      </td>
                      <td className='px-4 py-3 text-zinc-700 dark:text-zinc-300'>
                        {a.position?.title || '—'}
                      </td>
                      <td className='px-4 py-3'>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${a.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : a.status === 'accepted' ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' : a.status === 'denied' ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}
                        >
                          {a.status === 'pending' ? (
                            <IconClock size={14} />
                          ) : a.status === 'accepted' ? (
                            <IconCheck size={14} />
                          ) : (
                            <IconX size={14} />
                          )}{' '}
                          {a.status}
                        </span>
                      </td>
                      <td className='px-4 py-3 text-zinc-500'>
                        {new Date(a.createdAt).toLocaleString()}
                      </td>
                      <td className='px-4 py-3 text-zinc-500'>{a._count?.comments ?? 0}</td>
                      <td className='px-4 py-3 text-right'>
                        <Link
                          href={`/workspace/${wid}/applications/manage/review/${a.id}`}
                          className='inline-flex items-center justify-center rounded-xl px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5 transition-colors'
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DocsPanel>
      </div>
    </DocsPageShell>
  );
};

ManageApplications.layout = workspace;
export default ManageApplications;
