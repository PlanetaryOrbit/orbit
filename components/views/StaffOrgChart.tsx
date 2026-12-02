import Link from 'next/link';
import React, { useEffect, useMemo, useRef, useState } from 'react';

export type OrgChartNode = {
  userId: string;
  username: string | null;
  picture: string;
  rankName: string;
};

export type OrgChartEdge = { subordinateId: string; managerId: string };

type Props = {
  workspaceId: string;
  nodes: OrgChartNode[];
  edges: OrgChartEdge[];
  hasViewMemberProfiles: boolean;
};

const MAX_DEPTH = 48;
const CARD_CLASS =
  'group flex w-[6.5rem] flex-col items-center rounded-2xl bg-zinc-100/90 px-2 py-2.5 text-center transition hover:bg-primary/10 dark:bg-white/5 dark:hover:bg-primary/15 sm:w-[7.25rem]';

function PersonCard({
  node,
  workspaceId,
  hasViewMemberProfiles,
}: {
  node: OrgChartNode;
  workspaceId: string;
  hasViewMemberProfiles: boolean;
}) {
  const body = (
    <>
      <img
        src={node.picture}
        alt=''
        className='h-9 w-9 rounded-full object-cover ring-2 ring-white/80 dark:ring-zinc-900/80 sm:h-10 sm:w-10'
      />
      <span className='mt-1.5 w-full truncate text-[12px] font-semibold leading-tight text-zinc-900 dark:text-white sm:text-[13px]'>
        {node.username || 'Unknown'}
      </span>
      <span className='mt-0.5 w-full truncate text-[10px] leading-tight text-zinc-500 dark:text-zinc-400 sm:text-[11px]'>
        {node.rankName}
      </span>
    </>
  );

  if (hasViewMemberProfiles) {
    return (
      <Link
        href={`/workspace/${workspaceId}/profile/${node.userId}`}
        className={CARD_CLASS}
      >
        {body}
      </Link>
    );
  }

  return <div className={CARD_CLASS}>{body}</div>;
}

function ConnectorStem() {
  return (
    <div
      className='h-3 w-px shrink-0 bg-zinc-300/90 dark:bg-zinc-600/90'
      aria-hidden
    />
  );
}

function OrgSubtree({
  userId,
  nodesById,
  childrenByManager,
  workspaceId,
  hasViewMemberProfiles,
  depth,
}: {
  userId: string;
  nodesById: Map<string, OrgChartNode>;
  childrenByManager: Map<string, string[]>;
  workspaceId: string;
  hasViewMemberProfiles: boolean;
  depth: number;
}) {
  if (depth > MAX_DEPTH) return null;
  const node = nodesById.get(userId);
  if (!node) return null;

  const kids = [...(childrenByManager.get(userId) || [])].sort((a, b) => {
    const na = nodesById.get(a)?.username || '';
    const nb = nodesById.get(b)?.username || '';
    return na.localeCompare(nb);
  });

  const card = (
    <PersonCard
      node={node}
      workspaceId={workspaceId}
      hasViewMemberProfiles={hasViewMemberProfiles}
    />
  );

  if (kids.length === 0) return card;

  return (
    <div className='flex flex-col items-center'>
      {card}
      <ConnectorStem />
      <div className='relative flex items-start justify-center gap-x-2 pt-0 sm:gap-x-2.5'>
        {kids.length > 1 && (
          <div
            className='pointer-events-none absolute top-0 h-px bg-zinc-300/90 dark:bg-zinc-600/90'
            style={{
              left: `calc(${50 / kids.length}% )`,
              right: `calc(${50 / kids.length}% )`,
            }}
            aria-hidden
          />
        )}
        {kids.map((childId) => (
          <div
            key={childId}
            className='flex flex-col items-center'
          >
            <ConnectorStem />
            <OrgSubtree
              userId={childId}
              nodesById={nodesById}
              childrenByManager={childrenByManager}
              workspaceId={workspaceId}
              hasViewMemberProfiles={hasViewMemberProfiles}
              depth={depth + 1}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

const StaffOrgChart: React.FC<Props> = ({ workspaceId, nodes, edges, hasViewMemberProfiles }) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [contentHeight, setContentHeight] = useState(0);

  const { nodesById, childrenByManager, roots } = useMemo(() => {
    const nodesById = new Map(nodes.map((n) => [n.userId, n]));
    const childrenByManager = new Map<string, string[]>();
    const hasParentInChart = new Set<string>();

    for (const e of edges) {
      if (!nodesById.has(e.subordinateId) || !nodesById.has(e.managerId)) continue;
      hasParentInChart.add(e.subordinateId);
      if (!childrenByManager.has(e.managerId)) {
        childrenByManager.set(e.managerId, []);
      }
      const list = childrenByManager.get(e.managerId)!;
      if (!list.includes(e.subordinateId)) {
        list.push(e.subordinateId);
      }
    }

    const roots = nodes
      .map((n) => n.userId)
      .filter((id) => !hasParentInChart.has(id))
      .sort((a, b) => {
        const na = nodesById.get(a)?.username || '';
        const nb = nodesById.get(b)?.username || '';
        return na.localeCompare(nb);
      });

    return { nodesById, childrenByManager, roots };
  }, [nodes, edges]);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content || nodes.length === 0) return;

    const fit = () => {
      const available = viewport.clientWidth;
      const needed = content.scrollWidth;
      setContentHeight(content.offsetHeight);
      if (!available || !needed) {
        setScale(1);
        return;
      }
      const next = Math.min(1, Math.max(0.55, (available - 8) / needed));
      setScale(Number(next.toFixed(3)));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [nodes, edges, roots]);

  if (nodes.length === 0) {
    return (
      <div className='flex flex-col items-center justify-center rounded-2xl bg-zinc-50/80 py-14 text-center dark:bg-white/5'>
        <p className='text-sm font-medium text-zinc-700 dark:text-zinc-300'>
          No reporting hierarchy to show
        </p>
        <p className='mt-1 max-w-md px-4 text-xs text-zinc-500 dark:text-zinc-400'>
          Only members who report to someone or have someone reporting to them appear here. Assign
          line managers on member profiles to build an org chart.
        </p>
      </div>
    );
  }

  return (
    <div className='space-y-3'>
      <div className='flex items-start justify-between gap-3'>
        <p className='text-[11px] leading-snug text-zinc-500 sm:text-xs dark:text-zinc-400'>
          Reporting lines from line manager settings. Scaled to fit this panel.
        </p>
        <span className='shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500 tabular-nums dark:bg-white/5 dark:text-zinc-400'>
          {Math.round(scale * 100)}%
        </span>
      </div>

      <div
        ref={viewportRef}
        className='overflow-hidden rounded-2xl bg-zinc-50/60 py-5 dark:bg-white/[0.03]'
      >
        <div
          className='flex justify-center'
          style={{ height: contentHeight ? contentHeight * scale : undefined }}
        >
          <div
            ref={contentRef}
            className='flex min-w-min origin-top items-start justify-center gap-4 px-3 sm:gap-5'
            style={{ transform: `scale(${scale})` }}
          >
            {roots.map((rootId) => (
              <OrgSubtree
                key={rootId}
                userId={rootId}
                nodesById={nodesById}
                childrenByManager={childrenByManager}
                workspaceId={workspaceId}
                hasViewMemberProfiles={hasViewMemberProfiles}
                depth={0}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StaffOrgChart;
