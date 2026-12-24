import { DocsPageShell, DocsPageHeader, DocsPanel } from '@/components/docs/shell';
import workspace from '@/layouts/workspace';
import { pageWithLayout } from '@/layoutTypes';
import { withPermissionCheckSsr } from '@/utils/permissionsManager';
import { IconPlus, IconCopy, IconTrash, IconEdit } from '@tabler/icons-react';
import axios from 'axios';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

export const getServerSideProps = withPermissionCheckSsr(
  async () => ({ props: {} }),
  ['applications.manage'],
);

const emptyPosition = () => ({
  title: '',
  description: '',
  requirements: '',
  status: 'closed',
  department: '',
  minGroupRank: '',
  minAccountAgeDays: '',
  cooldownDays: 0,
  maxOpenApplications: 1,
  autoRankTargetRoleId: '',
  closeDate: '',
});

const PositionsManager: pageWithLayout = () => {
  const router = useRouter();
  const wid = String(router.query.id || '');
  const [positions, setPositions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<any>(emptyPosition());
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!wid) return;
    setLoading(true);
    try {
      const r = await axios.get(
        `/api/workspace/${wid}/applications/positions?includeQuestions=true`,
      );
      setPositions(r.data.positions || []);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to load positions');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (router.isReady) load();
  }, [router.isReady, wid]); // eslint-disable-line

  const openNew = () => {
    setEditing(null);
    setForm(emptyPosition());
  };
  const openEdit = (p: any) => {
    setEditing(p);
    setForm({
      title: p.title || '',
      description: p.description || '',
      requirements: p.requirements || '',
      status: p.status || 'closed',
      department: p.department || '',
      minGroupRank: p.minGroupRank ?? '',
      minAccountAgeDays: p.minAccountAgeDays ?? '',
      cooldownDays: p.cooldownDays ?? 0,
      maxOpenApplications: p.maxOpenApplications ?? 1,
      autoRankTargetRoleId: p.autoRankTargetRoleId ?? '',
      closeDate: p.closeDate ? new Date(p.closeDate).toISOString().slice(0, 16) : '',
    });
  };

  const save = async () => {
    if (!form.title.trim()) return toast.error('Title is required');
    setSaving(true);
    try {
      const payload = {
        ...form,
        minGroupRank: form.minGroupRank === '' ? null : Number(form.minGroupRank),
        minAccountAgeDays: form.minAccountAgeDays === '' ? null : Number(form.minAccountAgeDays),
        cooldownDays: Number(form.cooldownDays || 0),
        maxOpenApplications: Number(form.maxOpenApplications || 1),
        autoRankTargetRoleId:
          form.autoRankTargetRoleId === '' ? null : Number(form.autoRankTargetRoleId),
        closeDate: form.closeDate ? new Date(form.closeDate).toISOString() : null,
      };
      if (editing) {
        await axios.patch(`/api/workspace/${wid}/applications/positions/${editing.id}`, payload);
        toast.success('Position updated');
      } else {
        await axios.post(`/api/workspace/${wid}/applications/positions`, payload);
        toast.success('Position created');
      }
      setEditing(null);
      setForm(emptyPosition());
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to save position');
    } finally {
      setSaving(false);
    }
  };

  const del = async (id: string) => {
    if (!confirm('Delete this position and all its applications?')) return;
    try {
      await axios.delete(`/api/workspace/${wid}/applications/positions/${id}`);
      toast.success('Position deleted');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to delete position');
    }
  };
  const duplicate = async (id: string) => {
    try {
      await axios.post(`/api/workspace/${wid}/applications/positions/${id}/duplicate`);
      toast.success('Position duplicated');
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to duplicate');
    }
  };
  const toggleStatus = async (p: any) => {
    try {
      await axios.patch(`/api/workspace/${wid}/applications/positions/${p.id}`, {
        status: p.status === 'open' ? 'closed' : 'open',
      });
      await load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error || 'Failed to update status');
    }
  };

  return (
    <DocsPageShell className='max-w-7xl'>
      <DocsPageHeader
        title='Application positions'
        subtitle='Create positions, configure eligibility, and build the form questions.'
        backHref={`/workspace/${wid}/applications/manage`}
        action={
          <div className='flex gap-2 flex-wrap'>
            <Link
              href={`/workspace/${wid}/applications/manage/settings`}
              className='inline-flex items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-transparent px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800'
            >
              Settings
            </Link>
            <button
              onClick={openNew}
              className='inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90 disabled:opacity-50'
            >
              <IconPlus size={16} /> New position
            </button>
          </div>
        }
      />
      <div className='grid grid-cols-1 xl:grid-cols-3 gap-6'>
        <div className='xl:col-span-1 space-y-3'>
          <div className='rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden'>
            <div className='px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 text-sm font-medium text-zinc-900 dark:text-white'>
              Positions
            </div>
            {loading ? (
              <div className='p-4 text-sm text-zinc-500'>Loading…</div>
            ) : positions.length === 0 ? (
              <div className='p-4 text-sm text-zinc-500'>No positions yet.</div>
            ) : (
              <div className='divide-y divide-zinc-100 dark:divide-zinc-800'>
                {positions.map((p) => (
                  <div
                    key={p.id}
                    className={`p-4 ${editing?.id === p.id ? 'bg-primary/5' : ''}`}
                  >
                    <div className='flex items-start justify-between gap-3'>
                      <div>
                        <p className='font-medium text-zinc-900 dark:text-white'>{p.title}</p>
                        <p className='text-xs text-zinc-500 mt-0.5'>
                          {p.status} • {p._count?.questions || 0} questions •{' '}
                          {p._count?.applications || 0} applications
                        </p>
                      </div>
                      <button
                        onClick={() => toggleStatus(p)}
                        className={`text-xs px-2 py-1 rounded-full ${p.status === 'open' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}
                      >
                        {p.status}
                      </button>
                    </div>
                    <div className='flex gap-2 mt-3 flex-wrap'>
                      <button
                        onClick={() => openEdit(p)}
                        className='text-xs px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 inline-flex items-center gap-1'
                      >
                        <IconEdit size={14} /> Edit
                      </button>
                      <Link
                        href={`/workspace/${wid}/applications/manage/form/${p.id}`}
                        className='text-xs px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 inline-flex items-center gap-1'
                      >
                        Form builder
                      </Link>
                      <button
                        onClick={() => duplicate(p.id)}
                        className='text-xs px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 inline-flex items-center gap-1'
                      >
                        <IconCopy size={14} /> Duplicate
                      </button>
                      <button
                        onClick={() => del(p.id)}
                        className='text-xs px-2 py-1 rounded border border-red-200 dark:border-red-900 text-red-600 inline-flex items-center gap-1'
                      >
                        <IconTrash size={14} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className='xl:col-span-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5'>
          <h2 className='text-lg font-medium text-zinc-900 dark:text-white'>
            {editing ? 'Edit position' : 'Create position'}
          </h2>
          <p className='text-sm text-zinc-500 mt-1'>
            Configure the listing details and eligibility rules. Save the position, then use the
            form builder for questions.
          </p>

          <div className='grid grid-cols-1 md:grid-cols-2 gap-4 mt-5'>
            <div className='md:col-span-2'>
              <label className='block text-xs text-zinc-500 mb-1'>Title *</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div className='md:col-span-2'>
              <label className='block text-xs text-zinc-500 mb-1'>Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={4}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div className='md:col-span-2'>
              <label className='block text-xs text-zinc-500 mb-1'>Requirements</label>
              <textarea
                value={form.requirements}
                onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                rows={4}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              >
                <option value='closed'>Closed</option>
                <option value='open'>Open</option>
              </select>
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Department (optional)</label>
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Minimum group rank (optional)
              </label>
              <input
                type='number'
                value={form.minGroupRank}
                onChange={(e) => setForm({ ...form, minGroupRank: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Minimum account age days (optional)
              </label>
              <input
                type='number'
                value={form.minAccountAgeDays}
                onChange={(e) => setForm({ ...form, minAccountAgeDays: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Cooldown after denial (days)
              </label>
              <input
                type='number'
                min={0}
                value={form.cooldownDays}
                onChange={(e) => setForm({ ...form, cooldownDays: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Max pending applications per user
              </label>
              <input
                type='number'
                min={1}
                value={form.maxOpenApplications}
                onChange={(e) => setForm({ ...form, maxOpenApplications: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>
                Auto-rank target role ID (optional)
              </label>
              <input
                type='number'
                value={form.autoRankTargetRoleId}
                onChange={(e) => setForm({ ...form, autoRankTargetRoleId: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
                placeholder='Roblox group role rank number'
              />
              <p className='text-[11px] text-zinc-500 mt-1'>
                Used when auto-rank on accept is enabled. This is the Roblox role rank number.
              </p>
            </div>
            <div>
              <label className='block text-xs text-zinc-500 mb-1'>Close date (optional)</label>
              <input
                type='datetime-local'
                value={form.closeDate}
                onChange={(e) => setForm({ ...form, closeDate: e.target.value })}
                className='w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-white outline-none focus:ring-2 focus:ring-primary/30'
              />
            </div>
          </div>

          <div className='flex gap-2 mt-5'>
            <button
              onClick={save}
              disabled={saving}
              className='inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90 disabled:opacity-50'
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create position'}
            </button>
            {editing && (
              <button
                onClick={() => {
                  setEditing(null);
                  setForm(emptyPosition());
                }}
                className='px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm'
              >
                Cancel edit
              </button>
            )}
          </div>
        </div>
      </div>
    </DocsPageShell>
  );
};

PositionsManager.layout = workspace;
export default PositionsManager;
