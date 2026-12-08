import { workspacestate } from '@/state';
import { IconLoader2, IconUserOff } from '@tabler/icons-react';
import axios from 'axios';
import moment from 'moment';
import React, { FC, FormEvent, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useRecoilState } from 'recoil';

export type WorkspaceBan = {
  userId: number;
  username: string;
  picture: string | null;
  reason: string | null;
  createdAt: string;
  bannedBy: {
    userId: number;
    username: string | null;
  } | null;
};

type Props = {
  initialBans: WorkspaceBan[];
};

const inputClass =
  'w-full rounded-xl border-0 bg-zinc-100 px-3 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:ring-2 focus:ring-primary/30 dark:bg-white/5 dark:text-white dark:placeholder:text-zinc-500';

const Bans: FC<Props> = ({ initialBans }) => {
  const [workspace] = useRecoilState(workspacestate);
  const [bans, setBans] = useState<WorkspaceBan[]>(initialBans);
  const [username, setUsername] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [unbanning, setUnbanning] = useState<number | null>(null);

  useEffect(() => {
    setBans(initialBans);
  }, [initialBans]);

  const banUser = async (event: FormEvent) => {
    event.preventDefault();

    if (!username.trim() || submitting) return;

    setSubmitting(true);

    try {
      const res = await axios.post(`/api/workspace/${workspace.groupId}/bans`, {
        username: username.trim(),
        reason: reason.trim() || null,
      });

      const ban = res.data?.ban as WorkspaceBan | undefined;
      if (ban) {
        setBans((prev) => [ban, ...prev.filter((entry) => entry.userId !== ban.userId)]);
        setUsername('');
        setReason('');
        toast.success('User banned from the workspace.');
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Failed to ban user.');
    } finally {
      setSubmitting(false);
    }
  };

  const unbanUser = async (ban: WorkspaceBan) => {
    if (unbanning !== null) return;

    setUnbanning(ban.userId);

    try {
      await axios.delete(`/api/workspace/${workspace.groupId}/bans/${ban.userId}`);
      setBans((prev) => prev.filter((entry) => entry.userId !== ban.userId));
      toast.success(`${ban.username} can be added to the workspace again.`);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || 'Failed to unban user.');
    } finally {
      setUnbanning(null);
    }
  };

  return (
    <div className='rounded-2xl bg-white p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] sm:p-5 dark:bg-zinc-900/70 dark:shadow-zinc-950/30 space-y-4'>
      <div className='min-w-0'>
        <h3 className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>Workspace bans</h3>
        <p className='mt-0.5 max-w-2xl text-sm text-zinc-500 dark:text-zinc-400'>
          Banned users lose their roles and access to this workspace. Unban a user before adding
          them back.
        </p>
      </div>

      <form
        onSubmit={banUser}
        className='flex flex-col gap-2 sm:flex-row sm:items-start'
      >
        <div className='min-w-0 flex-1'>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder='Roblox username'
            aria-label='Roblox username'
            autoComplete='off'
            className={inputClass}
          />
        </div>
        <div className='min-w-0 flex-1'>
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder='Reason (optional)'
            aria-label='Ban reason'
            maxLength={500}
            className={inputClass}
          />
        </div>
        <button
          type='submit'
          disabled={!username.trim() || submitting}
          className='inline-flex items-center justify-center rounded-xl bg-red-600 px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50'
        >
          {submitting ? (
            <IconLoader2
              size={16}
              className='mr-1.5 shrink-0 animate-spin'
            />
          ) : (
            <IconUserOff
              size={16}
              className='mr-1.5 shrink-0'
            />
          )}
          Ban user
        </button>
      </form>

      {bans.length === 0 ? (
        <div className='rounded-xl border border-dashed border-zinc-200 px-4 py-8 text-center dark:border-zinc-800'>
          <p className='text-sm font-medium text-zinc-600 dark:text-zinc-300'>No banned users</p>
          <p className='mt-1 text-xs text-zinc-400 dark:text-zinc-500'>
            Users banned from this workspace will appear here.
          </p>
        </div>
      ) : (
        <div className='space-y-1.5'>
          {bans.map((ban) => (
            <div
              key={ban.userId}
              className='flex flex-col gap-3 rounded-xl bg-zinc-50/80 px-3 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-white/5'
            >
              <div className='flex min-w-0 items-center gap-3'>
                <img
                  src={ban.picture || '/default-avatar.jpg'}
                  alt=''
                  className='h-9 w-9 shrink-0 rounded-full object-cover'
                  onError={(event) => {
                    event.currentTarget.src = '/default-avatar.jpg';
                  }}
                />
                <div className='min-w-0'>
                  <p className='truncate text-sm font-medium text-zinc-900 dark:text-white'>
                    {ban.username}
                  </p>
                  <p className='truncate text-xs text-zinc-500 dark:text-zinc-400'>
                    {ban.reason || 'No reason provided'}
                  </p>
                  <p className='text-[11px] text-zinc-400 dark:text-zinc-500'>
                    Banned {moment(ban.createdAt).format('D MMM YYYY, HH:mm')}
                    {ban.bannedBy?.username ? ` by ${ban.bannedBy.username}` : ''}
                  </p>
                </div>
              </div>
              <button
                type='button'
                onClick={() => void unbanUser(ban)}
                disabled={unbanning !== null}
                className='inline-flex shrink-0 items-center justify-center rounded-xl bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200/80 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10'
              >
                {unbanning === ban.userId ? 'Unbanning…' : 'Unban'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Bans;
