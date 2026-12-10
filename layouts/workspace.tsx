import WorkspaceBirthdayPrompt from '@/components/bdayprompt';
import Sidebar from '@/components/sidebar';
import type { LayoutProps } from '@/layoutTypes';
import { workspacestate } from '@/state';
import axios from 'axios';
import clsx from 'clsx';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { useRecoilState } from 'recoil';

const workspace: LayoutProps = ({ children }) => {
  const [workspace, setWorkspace] = useRecoilState(workspacestate);
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const id = router.query.id;
    if (!id || typeof id !== 'string') return;

    const groupId = Number.parseInt(id, 10);
    if (!Number.isFinite(groupId)) return;

    if (workspace.groupId === groupId && workspace.groupName) return;

    const requestId = ++requestIdRef.current;

    void (async () => {
      try {
        const res = await axios.get(`/api/workspace/${id}`);
        if (requestId !== requestIdRef.current) return;
        setWorkspace(res.data.workspace);
      } catch {
        if (requestId !== requestIdRef.current) return;
        router.push('/');
      }
    })();
  }, [router, router.query.id, setWorkspace, workspace.groupId, workspace.groupName]);

  return (
    <div className='h-screen bg-zinc-50 dark:bg-zinc-950'>
      <Head>
        <title>{workspace.groupName ? `Orbit - ${workspace.groupName}` : 'Loading...'}</title>
        <link
          rel='icon'
          href={`${workspace.groupThumbnail}`}
        />
      </Head>
      <div className='flex h-screen overflow-hidden'>
        <Sidebar
          isCollapsed={isCollapsed}
          setIsCollapsed={setIsCollapsed}
        />

        <main
          className={clsx(
            'flex-1 overflow-y-auto bg-zinc-50 dark:bg-zinc-950',
            'pb-20 lg:pb-0',
          )}
        >
          <div className='relative z-10'>{children}</div>
          {router.query.id && <WorkspaceBirthdayPrompt workspaceId={router.query.id as string} />}
        </main>
      </div>
    </div>
  );
};

export default workspace;
