import { DocsPageShell, DocsPageHeader, DocsPanel } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { getConfig } from '@/utils/configEngine';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
import axios from 'axios';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

export const getServerSideProps = withPermissionCheckSsr(async ({ params }) => {
  const workspaceGroupId = parseInt(params?.id as string);
  const cfg = await getConfig('applications', workspaceGroupId);
  if (!(cfg as any)?.enabled) return { notFound: true };
  return { props: {} };
});

const ApplyPage: pageWithLayout = () => {
  const router = useRouter();
  const { id, positionId } = router.query as { id: string; positionId: string };
  const [data, setData] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!router.isReady || !id || !positionId) return;
    setLoading(true);
    axios
      .get(`/api/workspace/${id}/applications/list/${positionId}`)
      .then((r) => {
        setData(r.data);
        const initial: Record<string, any> = {};
        for (const q of r.data.position?.questions || []) {
          initial[q.id] = q.type === 'checkboxes' ? [] : q.type === 'yes_no' ? null : '';
        }
        setAnswers(initial);
      })
      .catch((e) => toast.error(e?.response?.data?.error || 'Failed to load application'))
      .finally(() => setLoading(false));
  }, [router.isReady, id, positionId]);

  const setAnswer = (qid: string, value: any) => setAnswers((p) => ({ ...p, [qid]: value }));
  const toggleCheckbox = (qid: string, opt: string) => {
    setAnswers((p) => {
      const cur = Array.isArray(p[qid]) ? p[qid] : [];
      return {
        ...p,
        [qid]: cur.includes(opt) ? cur.filter((x: string) => x !== opt) : [...cur, opt],
      };
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.eligibility?.eligible) return toast.error('You are not eligible for this position.');
    setSubmitting(true);
    try {
      await axios.post(`/api/workspace/${id}/applications/submit`, { positionId, answers });
      toast.success('Application submitted!');
      router.push(`/workspace/${id}/applications?tab=mine`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Failed to submit application');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading)
    return (
      <DocsPageShell className='max-w-3xl'>
        <DocsPanel className='p-8 text-sm text-zinc-500 dark:text-zinc-400'>Loading…</DocsPanel>
      </DocsPageShell>
    );
  const p = data?.position;
  if (!p)
    return (
      <DocsPageShell className='max-w-3xl'>
        <DocsPanel className='p-8 text-sm text-zinc-500 dark:text-zinc-400'>
          Position not found.
        </DocsPanel>
      </DocsPageShell>
    );

  return (
    <DocsPageShell className='max-w-3xl'>
      <DocsPageHeader
        title={p.title}
        subtitle={p.description || 'Complete the form below to submit your application.'}
        backHref={`/workspace/${id}/applications`}
      />
      {p.requirements && (
        <DocsPanel className='p-4 sm:p-5 mb-4'>
          <p className='text-[11px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500'>
            Requirements
          </p>
          <p className='text-sm text-zinc-700 dark:text-zinc-300 mt-1 whitespace-pre-wrap'>
            {p.requirements}
          </p>
        </DocsPanel>
      )}

      {!data?.eligibility?.eligible && (
        <div className='mb-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 px-4 py-3'>
          <p className='text-sm font-medium text-amber-800 dark:text-amber-300'>
            You can't submit this application
          </p>
          <ul className='mt-1 text-sm text-amber-700 dark:text-amber-400 list-disc pl-5'>
            {(data?.eligibility?.reasons || []).map((r: string, i: number) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      <form
        onSubmit={submit}
        className='space-y-4'
      >
        {(p.questions || []).map((q: any) => (
          <div
            key={q.id}
            className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-4 sm:p-5'
          >
            <label className='block text-sm font-medium text-zinc-900 dark:text-white'>
              {q.label} {q.required && <span className='text-red-500'>*</span>}
            </label>
            {q.helpText && <p className='text-xs text-zinc-500 mt-1'>{q.helpText}</p>}

            {q.type === 'short_text' && (
              <input
                value={answers[q.id] ?? ''}
                onChange={(e) => setAnswer(q.id, e.target.value)}
                required={q.required}
                minLength={q.minLength ?? undefined}
                maxLength={q.maxLength ?? 300}
                className='mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm'
              />
            )}
            {q.type === 'long_text' && (
              <textarea
                value={answers[q.id] ?? ''}
                onChange={(e) => setAnswer(q.id, e.target.value)}
                required={q.required}
                minLength={q.minLength ?? undefined}
                maxLength={q.maxLength ?? 5000}
                rows={5}
                className='mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm'
              />
            )}
            {q.type === 'number' && (
              <input
                type='number'
                value={answers[q.id] ?? ''}
                onChange={(e) =>
                  setAnswer(q.id, e.target.value === '' ? '' : Number(e.target.value))
                }
                required={q.required}
                min={q.minLength ?? undefined}
                max={q.maxLength ?? undefined}
                className='mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm'
              />
            )}
            {q.type === 'yes_no' && (
              <div className='mt-2 flex gap-3'>
                {['Yes', 'No'].map((opt) => {
                  const val = opt === 'Yes';
                  const selected = answers[q.id] === val;
                  return (
                    <button
                      type='button'
                      key={opt}
                      onClick={() => setAnswer(q.id, val)}
                      className={`inline-flex items-center justify-center rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${selected ? 'bg-primary text-white' : 'border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            )}
            {(q.type === 'multiple_choice' || q.type === 'dropdown') &&
              (q.type === 'dropdown' ? (
                <select
                  value={answers[q.id] ?? ''}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  required={q.required}
                  className='mt-2 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent px-3 py-2 text-sm'
                >
                  <option value=''>Select an option…</option>
                  {(q.options || []).map((opt: string) => (
                    <option
                      key={opt}
                      value={opt}
                    >
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <div className='mt-2 space-y-2'>
                  {(q.options || []).map((opt: string) => (
                    <label
                      key={opt}
                      className='flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200'
                    >
                      <input
                        type='radio'
                        name={q.id}
                        checked={answers[q.id] === opt}
                        onChange={() => setAnswer(q.id, opt)}
                        required={q.required}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ))}
            {q.type === 'checkboxes' && (
              <div className='mt-2 space-y-2'>
                {(q.options || []).map((opt: string) => {
                  const checked = Array.isArray(answers[q.id]) && answers[q.id].includes(opt);
                  return (
                    <label
                      key={opt}
                      className='flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200'
                    >
                      <input
                        type='checkbox'
                        checked={checked}
                        onChange={() => toggleCheckbox(q.id, opt)}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {p.questions?.length === 0 && (
          <div className='rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-sm text-zinc-500'>
            No questions configured for this position. You can still submit your application.
          </div>
        )}

        <div className='flex items-center gap-3'>
          <button
            type='submit'
            disabled={submitting || !data?.eligibility?.eligible}
            className='inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90 disabled:opacity-50'
          >
            {submitting ? 'Submitting…' : 'Submit application'}
          </button>
          <button
            type='button'
            onClick={() => router.push(`/workspace/${id}/applications`)}
            className='px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm text-zinc-700 dark:text-zinc-200'
          >
            Cancel
          </button>
        </div>
      </form>
    </DocsPageShell>
  );
};

ApplyPage.layout = workspace;
export default ApplyPage;
