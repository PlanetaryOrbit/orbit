import { DocsPageShell, DocsPageHeader, DocsPanel } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { workspacestate } from '@/state';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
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

const ReviewApplication: pageWithLayout = () => {
  const router = useRouter();
  const workspace = useRecoilValue(workspacestate);
  const wid = String(router.query.id || workspace.groupId);
  const appId = String(router.query.applicationId || '');
  const [app, setApp] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canReview =
    workspace.yourPermission?.includes('applications.review') ||
    workspace.yourPermission?.includes('applications.manage') ||
    workspace.yourPermission?.includes('admin');

  const load = async () => {
    if (!wid || !appId) return;
    setLoading(true);
    try {
      const r = await axios.get(`/api/workspace/${wid}/applications/submissions/${appId}`);
      setApp(r.data.application);
      setReason(r.data.application?.decisionReason || '');
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to load application');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, wid, appId]); // eslint-disable-line

  const decide = async (action: 'accept' | 'deny') => {
    if (!reason.trim()) return toast.error('Please provide a decision reason.');
    setSubmitting(true);
    try {
      const r = await axios.patch(`/api/workspace/${wid}/applications/submissions/${appId}`, {
        action,
        reason,
      });
      toast.success(action === 'accept' ? 'Application accepted' : 'Application denied');
      if (r.data.rankError) toast.error(`Decision saved, but ranking failed: ${r.data.rankError}`);
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to review application');
    } finally {
      setSubmitting(false);
    }
  };

  const addComment = async () => {
    if (!comment.trim()) return;
    try {
      await axios.post(`/api/workspace/${wid}/applications/submissions/${appId}/comments`, {
        content: comment,
      });
      setComment('');
      toast.success('Comment added');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to add comment');
    }
  };

  const retryRank = async () => {
    try {
      const r = await axios.post(
        `/api/workspace/${wid}/applications/submissions/${appId}/retry-rank`,
      );
      if (r.data.success) toast.success('Rank applied successfully');
      else toast.error(r.data.rankError || 'Failed to apply rank');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to retry ranking');
    }
  };

  if (loading)
    return (
      <DocsPageShell className='max-w-6xl'>
        <DocsPanel className='p-8 text-sm text-zinc-500 dark:text-zinc-400'>Loading…</DocsPanel>
      </DocsPageShell>
    );
  if (!app)
    return (
      <DocsPageShell className='max-w-6xl'>
        <DocsPanel className='p-8 text-sm text-zinc-500 dark:text-zinc-400'>
          Application not found.
        </DocsPanel>
      </DocsPageShell>
    );

  const answersByQuestion = new Map((app.answers || []).map((a: any) => [a.questionId, a]));
  const profile = app.applicantProfile || {};

  return (
    <DocsPageShell className='max-w-6xl'>
      <DocsPageHeader
        title={app.position?.title || 'Application'}
        subtitle={`Submitted ${new Date(app.createdAt).toLocaleString()} • Status: ${app.status}`}
        backHref={`/workspace/${wid}/applications/manage`}
      />
      <div className='space-y-6'>
        <div>
          <span
            className={`inline-flex px-3 py-1.5 rounded-full text-sm font-medium ${app.status === 'pending' ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' : app.status === 'accepted' ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' : app.status === 'denied' ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}
          >
            {app.status}
          </span>
        </div>
      </div>

      <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
        <div className='lg:col-span-2 space-y-6'>
          <div className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-5 sm:p-6'>
            <h2 className='text-sm font-semibold text-zinc-900 dark:text-white mb-4'>Answers</h2>
            <div className='space-y-4'>
              {(app.position?.questions || []).length === 0 && (
                <p className='text-sm text-zinc-500'>
                  No questions were configured for this position.
                </p>
              )}
              {(app.position?.questions || [])
                .sort((a: any, b: any) => a.order - b.order)
                .map((q: any) => {
                  const ans: any = answersByQuestion.get(q.id);
                  let value: any = ans?.value;
                  if (Array.isArray(value)) value = value.join(', ');
                  if (typeof value === 'boolean') value = value ? 'Yes' : 'No';
                  if (value === null || value === undefined || value === '') value = '—';
                  return (
                    <div
                      key={q.id}
                      className='border-b border-zinc-100 dark:border-zinc-800 last:border-0 pb-4 last:pb-0'
                    >
                      <p className='text-xs font-medium text-zinc-500 uppercase tracking-wide'>
                        {q.label}
                      </p>
                      <p className='mt-1 text-sm text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap'>
                        {String(value)}
                      </p>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-5 sm:p-6'>
            <h2 className='text-sm font-semibold text-zinc-900 dark:text-white mb-4'>
              Previous applications from this user
            </h2>
            {!app.history || app.history.length === 0 ? (
              <p className='text-sm text-zinc-500'>No previous applications.</p>
            ) : (
              <div className='space-y-2'>
                {app.history.map((h: any) => (
                  <div
                    key={h.id}
                    className='flex items-center justify-between text-sm py-2 border-b border-zinc-100 dark:border-zinc-800 last:border-0'
                  >
                    <div>
                      <p className='text-zinc-800 dark:text-zinc-200'>
                        {h.position?.title || 'Unknown position'}
                      </p>
                      <p className='text-xs text-zinc-500'>
                        {new Date(h.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <span className='text-xs px-2 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'>
                      {h.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-5 sm:p-6'>
            <h2 className='text-sm font-semibold text-zinc-900 dark:text-white mb-4'>
              Internal comments
            </h2>
            <div className='space-y-3'>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                placeholder='Add an internal comment for reviewers...'
                className='w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm'
              />
              <button
                onClick={addComment}
                className='inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800'
              >
                Add comment
              </button>
              <div className='space-y-3 pt-2'>
                {(app.comments || []).map((c: any) => (
                  <div
                    key={c.id}
                    className='rounded-lg bg-zinc-50 dark:bg-zinc-800/50 p-3'
                  >
                    <div className='flex items-center gap-2 mb-1'>
                      <img
                        src={
                          c.author?.picture || `/api/workspace/${wid}/avatar/${c.author?.userid}`
                        }
                        alt=''
                        className='w-5 h-5 rounded-full'
                      />
                      <span className='text-xs font-medium text-zinc-700 dark:text-zinc-200'>
                        {c.author?.username || 'Staff'}
                      </span>
                      <span className='text-xs text-zinc-500'>
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className='text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap'>
                      {c.content}
                    </p>
                  </div>
                ))}
                {(!app.comments || app.comments.length === 0) && (
                  <p className='text-sm text-zinc-500'>No comments yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className='space-y-6'>
          <div className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-5 sm:p-6'>
            <h2 className='text-sm font-semibold text-zinc-900 dark:text-white mb-4'>Applicant</h2>
            <div className='flex items-center gap-3'>
              <img
                src={profile.avatarUrl || `/api/workspace/${wid}/avatar/${app.applicantRobloxId}`}
                alt=''
                className='w-14 h-14 rounded-full bg-zinc-200'
              />
              <div>
                <p className='font-medium text-zinc-900 dark:text-white'>
                  {profile.username || app.applicantUsername || app.applicantRobloxId}
                </p>
                <p className='text-xs text-zinc-500'>Roblox ID: {String(app.applicantRobloxId)}</p>
              </div>
            </div>
            <div className='mt-4 space-y-2 text-sm'>
              <div className='flex justify-between'>
                <span className='text-zinc-500'>Group rank</span>
                <span className='text-zinc-800 dark:text-zinc-200'>
                  {profile.rank ?? 'Unknown'}
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-zinc-500'>Account age</span>
                <span className='text-zinc-800 dark:text-zinc-200'>
                  {profile.accountAgeDays != null ? `${profile.accountAgeDays} days` : 'Unknown'}
                </span>
              </div>
              <div className='flex justify-between'>
                <span className='text-zinc-500'>Account created</span>
                <span className='text-zinc-800 dark:text-zinc-200'>
                  {profile.accountCreatedAt
                    ? new Date(profile.accountCreatedAt).toLocaleDateString()
                    : 'Unknown'}
                </span>
              </div>
            </div>
          </div>

          <div className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-5 sm:p-6'>
            <h2 className='text-sm font-semibold text-zinc-900 dark:text-white mb-3'>Decision</h2>
            {app.status !== 'pending' && (
              <div className='mb-4 text-sm'>
                <p className='text-zinc-500'>
                  Reviewed {app.reviewedAt ? new Date(app.reviewedAt).toLocaleString() : ''}
                </p>
                {app.decisionReason && (
                  <p className='mt-1 text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap'>
                    {app.decisionReason}
                  </p>
                )}
                {app.status === 'accepted' && app.position?.autoRankTargetRoleId != null && (
                  <div
                    className={`mt-3 rounded-lg p-3 text-xs ${app.rankApplied ? 'bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300'}`}
                  >
                    {app.rankApplied
                      ? 'Ranking was applied.'
                      : `Ranking was not applied${app.rankError ? `: ${app.rankError}` : '.'}`}
                    {!app.rankApplied && canReview && (
                      <button
                        onClick={retryRank}
                        className='ml-2 underline font-medium'
                      >
                        Retry rank
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {canReview ? (
              <>
                <label className='block text-xs text-zinc-500 mb-1'>
                  Decision reason (required)
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={4}
                  className='w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm'
                  placeholder='Explain the decision for the applicant...'
                />
                <div className='flex gap-2 mt-3'>
                  <button
                    disabled={submitting || app.status !== 'pending'}
                    onClick={() => decide('accept')}
                    className='flex-1 px-3 py-2 rounded-lg bg-green-600 text-white text-sm font-medium disabled:opacity-50'
                  >
                    Accept
                  </button>
                  <button
                    disabled={submitting || app.status !== 'pending'}
                    onClick={() => decide('deny')}
                    className='flex-1 px-3 py-2 rounded-lg bg-red-600 text-white text-sm font-medium disabled:opacity-50'
                  >
                    Deny
                  </button>
                </div>
                {app.status !== 'pending' && (
                  <p className='text-xs text-zinc-500 mt-2'>
                    This application has already been reviewed.
                  </p>
                )}
              </>
            ) : (
              <p className='text-sm text-zinc-500'>You have view access only.</p>
            )}
          </div>
        </div>
      </div>
    </DocsPageShell>
  );
};

ReviewApplication.layout = workspace;
export default ReviewApplication;
