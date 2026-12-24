import { DocsPageShell, DocsPageHeader, DocsPanel, DocsEmptyState } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
import { DndContext, closestCenter, DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconGripVertical, IconTrash, IconPlus } from '@tabler/icons-react';
import axios from 'axios';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

export const getServerSideProps = withPermissionCheckSsr(
  async () => ({ props: {} }),
  ['applications.manage'],
);

const QUESTION_TYPES = [
  { value: 'short_text', label: 'Short text' },
  { value: 'long_text', label: 'Long text' },
  { value: 'multiple_choice', label: 'Multiple choice' },
  { value: 'checkboxes', label: 'Checkboxes' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'number', label: 'Number' },
  { value: 'yes_no', label: 'Yes / No' },
];

function SortableQuestion({
  q,
  onChange,
  onDelete,
}: {
  q: any;
  onChange: (v: any) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: q.id || q._tmpId,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const needsOptions = ['multiple_choice', 'checkboxes', 'dropdown'].includes(q.type);
  return (
    <div
      ref={setNodeRef}
      style={style}
      className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-4 sm:p-5'
    >
      <div className='flex gap-3'>
        <button
          type='button'
          className='mt-2 text-zinc-400 cursor-grab'
          {...attributes}
          {...listeners}
        >
          <IconGripVertical size={18} />
        </button>
        <div className='flex-1 space-y-3'>
          <div className='grid grid-cols-1 md:grid-cols-2 gap-3'>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Label *</label>
              <input
                value={q.label}
                onChange={(e) => onChange({ ...q, label: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Type</label>
              <select
                value={q.type}
                onChange={(e) =>
                  onChange({
                    ...q,
                    type: e.target.value,
                    options: ['multiple_choice', 'checkboxes', 'dropdown'].includes(e.target.value)
                      ? q.options?.length
                        ? q.options
                        : ['Option 1', 'Option 2']
                      : [],
                  })
                }
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              >
                {QUESTION_TYPES.map((t) => (
                  <option
                    key={t.value}
                    value={t.value}
                  >
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className='block text-xs text-zinc-500 mb-1'>Help text (optional)</label>
            <input
              value={q.helpText || ''}
              onChange={(e) => onChange({ ...q, helpText: e.target.value })}
              className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
            />
          </div>
          {needsOptions && (
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Options (one per line)</label>
              <textarea
                value={(q.options || []).join('\n')}
                onChange={(e) => onChange({ ...q, options: e.target.value.split('\n') })}
                rows={4}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
              <p className='text-[11px] text-zinc-500 mt-1'>Blank lines are ignored on save.</p>
            </div>
          )}
          <div className='flex flex-wrap gap-4 items-center'>
            <label className='inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-200'>
              <input
                type='checkbox'
                checked={!!q.required}
                onChange={(e) => onChange({ ...q, required: e.target.checked })}
              />{' '}
              Required
            </label>
            {(q.type === 'short_text' || q.type === 'long_text' || q.type === 'number') && (
              <>
                <label className='text-xs text-zinc-500 flex items-center gap-2'>
                  Min{' '}
                  <input
                    type='number'
                    value={q.minLength ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...q,
                        minLength: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className='w-24 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
                  />
                </label>
                <label className='text-xs text-zinc-500 flex items-center gap-2'>
                  Max{' '}
                  <input
                    type='number'
                    value={q.maxLength ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...q,
                        maxLength: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                    className='w-24 px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
                  />
                </label>
              </>
            )}
            <button
              type='button'
              onClick={onDelete}
              className='ml-auto text-red-600 text-sm inline-flex items-center gap-1'
            >
              <IconTrash size={15} /> Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const FormBuilder: pageWithLayout = () => {
  const router = useRouter();
  const { id, positionId } = router.query as any;
  const [position, setPosition] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!id || !positionId) return;
    setLoading(true);
    try {
      const r = await axios.get(`/api/workspace/${id}/applications/positions/${positionId}`);
      setPosition(r.data.position);
      setQuestions(
        (r.data.position?.questions || []).map((q: any) => ({
          ...q,
          options: Array.isArray(q.options) ? q.options : [],
        })),
      );
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to load form');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, id, positionId]); // eslint-disable-line

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        _tmpId: `tmp_${Date.now()}_${Math.random()}`,
        label: '',
        helpText: '',
        type: 'short_text',
        options: [],
        required: false,
        minLength: null,
        maxLength: null,
      },
    ]);
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setQuestions((items) => {
      const oldIndex = items.findIndex((i) => (i.id || i._tmpId) === active.id);
      const newIndex = items.findIndex((i) => (i.id || i._tmpId) === over.id);
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const saveAll = async () => {
    // validate
    for (const q of questions) {
      if (!q.label.trim()) return toast.error('Each question needs a label.');
      if (['multiple_choice', 'checkboxes', 'dropdown'].includes(q.type)) {
        const opts = (q.options || []).map((s: string) => s.trim()).filter(Boolean);
        if (opts.length < 2)
          return toast.error(`"${q.label || 'A choice question'}" needs at least 2 options.`);
      }
    }
    setSaving(true);
    try {
      // simplest approach: delete removed on server? We'll upsert by diff.
      const existingIds = new Set(questions.filter((q) => q.id).map((q) => q.id));
      const original = (position?.questions || []).map((q: any) => q.id);
      for (const qid of original) {
        if (!existingIds.has(qid)) {
          await axios.delete(
            `/api/workspace/${id}/applications/positions/${positionId}/questions/${qid}`,
          );
        }
      }
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const payload = {
          label: q.label.trim(),
          helpText: q.helpText?.trim() || null,
          type: q.type,
          options: ['multiple_choice', 'checkboxes', 'dropdown'].includes(q.type)
            ? (q.options || []).map((s: string) => s.trim()).filter(Boolean)
            : null,
          required: !!q.required,
          minLength: q.minLength === '' || q.minLength == null ? null : Number(q.minLength),
          maxLength: q.maxLength === '' || q.maxLength == null ? null : Number(q.maxLength),
          order: i,
        };
        if (q.id) {
          await axios.patch(
            `/api/workspace/${id}/applications/positions/${positionId}/questions/${q.id}`,
            payload,
          );
        } else {
          await axios.post(
            `/api/workspace/${id}/applications/positions/${positionId}/questions`,
            payload,
          );
        }
      }
      toast.success('Form saved');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to save form');
    } finally {
      setSaving(false);
    }
  };

  if (loading)
    return (
      <DocsPageShell className='max-w-5xl'>
        <DocsPanel className='p-8 text-sm text-zinc-500 dark:text-zinc-400'>Loading…</DocsPanel>
      </DocsPageShell>
    );

  return (
    <DocsPageShell className='max-w-5xl'>
      <DocsPageHeader
        title={`Form builder${position?.title ? `: ${position.title}` : ''}`}
        subtitle='Add, edit, remove, and drag to reorder questions.'
        backHref={`/workspace/${id}/applications/manage/positions`}
        action={
          <div className='flex gap-2 flex-wrap'>
            <button
              onClick={addQuestion}
              className='inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800'
            >
              <IconPlus size={16} /> Add question
            </button>
            <button
              onClick={saveAll}
              disabled={saving}
              className='inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90 disabled:opacity-50'
            >
              {saving ? 'Saving…' : 'Save form'}
            </button>
          </div>
        }
      />
      <div className='space-y-6'>
        <DndContext
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={questions.map((q) => q.id || q._tmpId)}
            strategy={verticalListSortingStrategy}
          >
            <div className='space-y-3'>
              {questions.map((q, idx) => (
                <SortableQuestion
                  key={q.id || q._tmpId}
                  q={q}
                  onChange={(v) => setQuestions((prev) => prev.map((x, i) => (i === idx ? v : x)))}
                  onDelete={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>

        {questions.length === 0 && (
          <DocsEmptyState
            icon={IconPlus}
            title='No questions yet'
            description='Add questions to build the application form.'
            action={
              <button
                onClick={addQuestion}
                className='inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90'
              >
                <IconPlus size={16} /> Add question
              </button>
            }
          />
        )}

        <div className='rounded-2xl bg-white dark:bg-zinc-900/70 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:shadow-zinc-950/30 p-5 sm:p-6'>
          <h2 className='text-sm font-semibold text-zinc-900 dark:text-white mb-3'>Live preview</h2>
          <div className='space-y-4'>
            {questions.map((q, i) => (
              <div key={q.id || q._tmpId || i}>
                <p className='text-sm font-medium text-zinc-900 dark:text-white'>
                  {q.label || 'Untitled question'}{' '}
                  {q.required && <span className='text-red-500'>*</span>}
                </p>
                {q.helpText && <p className='text-xs text-zinc-500 mt-0.5'>{q.helpText}</p>}
                <div className='mt-2'>
                  {q.type === 'short_text' && (
                    <input
                      disabled
                      className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 text-sm text-zinc-900 dark:text-white'
                      placeholder='Short answer'
                    />
                  )}
                  {q.type === 'long_text' && (
                    <textarea
                      disabled
                      rows={3}
                      className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 text-sm text-zinc-900 dark:text-white'
                      placeholder='Long answer'
                    />
                  )}
                  {q.type === 'number' && (
                    <input
                      disabled
                      type='number'
                      className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 text-sm text-zinc-900 dark:text-white'
                      placeholder='Number'
                    />
                  )}
                  {q.type === 'yes_no' && (
                    <div className='flex gap-2'>
                      <span className='px-3 py-1.5 rounded border border-zinc-200 text-sm text-zinc-500'>
                        Yes
                      </span>
                      <span className='px-3 py-1.5 rounded border border-zinc-200 text-sm text-zinc-500'>
                        No
                      </span>
                    </div>
                  )}
                  {(q.type === 'multiple_choice' ||
                    q.type === 'dropdown' ||
                    q.type === 'checkboxes') && (
                    <div className='space-y-1'>
                      {(q.options || [])
                        .filter((o: string) => o.trim())
                        .map((o: string, oi: number) => (
                          <div
                            key={oi}
                            className='text-sm text-zinc-600 dark:text-zinc-300'
                          >
                            {q.type === 'checkboxes' ? '☐' : '○'} {o}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {questions.length === 0 && (
              <p className='text-sm text-zinc-500'>Preview will appear here.</p>
            )}
          </div>
        </div>
      </div>
    </DocsPageShell>
  );
};

FormBuilder.layout = workspace;
export default FormBuilder;
