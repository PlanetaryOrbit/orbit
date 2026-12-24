import { useMailSummary } from '@/hooks/useMailSummary';
import { loginState, workspacestate } from '@/state';
import { highResGroupLogo } from '@/utils/groupLogo';
import { Menu, Listbox } from '@headlessui/react';
import {
  IconHome,
  IconHomeFilled,
  IconMessage2,
  IconMessage2Filled,
  IconClipboardList,
  IconClipboardListFilled,
  IconBell,
  IconBellFilled,
  IconUser,
  IconUserFilled,
  IconSettings,
  IconSettingsFilled,
  IconChevronDown,
  IconFileText,
  IconFileTextFilled,
  IconShield,
  IconShieldFilled,
  IconCheck,
  IconRosetteDiscountCheck,
  IconRosetteDiscountCheckFilled,
  IconChevronLeft,
  IconSun,
  IconMoon,
  IconLogout,
  IconClock,
  IconClockFilled,
  IconTarget,
  IconGridDots,
  IconChevronRight,
  IconArrowUp,
  IconUserCog,
  IconMail,
} from '@tabler/icons-react';
import axios from 'axios';
import clsx from 'clsx';
import type { NextPage } from 'next';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/router';
import { useState, useEffect, useRef } from 'react';
import { useRecoilState } from 'recoil';

interface SidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (value: boolean) => void;
}

function resolveWorkspaceName(customName: string | undefined, groupName: string): string {
  return customName && customName.trim().length > 0 ? customName : groupName;
}

function MobileWorkspaceSwitcher({
  login,
  workspace,
  onSelect,
  onGoHome,
}: {
  login: any;
  workspace: any;
  onSelect: (ws: any) => void;
  onGoHome: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const otherWorkspaces =
    login?.workspaces?.filter((ws: any) => ws.groupId !== workspace.groupId) ?? [];

  const currentName = resolveWorkspaceName(
    login?.workspaces?.find((ws: any) => ws.groupId === workspace.groupId)?.customName,
    workspace.groupName,
  );

  return (
    <div className='rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 overflow-hidden'>
      <button
        type='button'
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className='w-full min-w-0 flex items-center gap-2.5 px-3 py-2.5 outline-none transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
      >
        <img
          src={highResGroupLogo(workspace.groupThumbnail, '/favicon.png')}
          alt=''
          className='w-8 h-8 rounded-lg object-contain bg-white dark:bg-zinc-700 shrink-0'
        />
        <div className='flex-1 min-w-0 text-left'>
          <p className='text-sm font-semibold text-zinc-900 dark:text-white truncate leading-tight'>
            {currentName}
          </p>
          <p className='text-[10px] text-zinc-400 dark:text-zinc-500 leading-tight'>
            {expanded ? 'Choose a workspace' : 'Tap to switch workspace'}
          </p>
        </div>
        <IconChevronDown
          className={clsx(
            'w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-300',
            expanded && 'rotate-180',
          )}
          stroke={2}
        />
      </button>

      <div
        className={clsx(
          'grid transition-all duration-300 ease-out',
          expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className='overflow-hidden'>
          <div className='px-2 pb-2 pt-0.5 flex flex-col gap-0.5'>
            {otherWorkspaces.length > 0 ? (
              otherWorkspaces.map((ws: any) => (
                <button
                  key={ws.groupId}
                  type='button'
                  onClick={() => {
                    setExpanded(false);
                    onSelect(ws);
                  }}
                  className='w-full flex items-center gap-3 p-2 rounded-xl text-left hover:bg-white dark:hover:bg-zinc-800 active:bg-zinc-100 dark:active:bg-zinc-700/60 transition-colors duration-150 outline-none select-none'
                >
                  <img
                    src={highResGroupLogo(ws.groupThumbnail, '/favicon.svg')}
                    alt=''
                    className='w-8 h-8 rounded-lg object-cover bg-white dark:bg-zinc-700 shrink-0'
                  />
                  <span className='flex-1 min-w-0 text-sm font-medium text-zinc-700 dark:text-zinc-300 truncate'>
                    {resolveWorkspaceName(ws.customName, ws.groupName)}
                  </span>
                </button>
              ))
            ) : (
              <p className='text-xs text-zinc-400 dark:text-zinc-500 text-center py-3'>
                No other workspaces available
              </p>
            )}

            <button
              type='button'
              onClick={() => {
                setExpanded(false);
                onGoHome();
              }}
              className='w-full flex items-center gap-3 p-2 mt-0.5 rounded-xl text-left hover:bg-white dark:hover:bg-zinc-800 active:bg-zinc-100 dark:active:bg-zinc-700/60 transition-colors duration-150 outline-none select-none'
            >
              <span className='flex items-center justify-center w-8 h-8 rounded-lg bg-white dark:bg-zinc-700 text-zinc-500 dark:text-zinc-400 shrink-0'>
                <IconGridDots
                  className='w-4 h-4'
                  stroke={1.5}
                />
              </span>
              <span className='flex-1 min-w-0 text-sm font-medium text-zinc-500 dark:text-zinc-400 truncate'>
                All workspaces
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const Sidebar: NextPage<SidebarProps> = ({ isCollapsed, setIsCollapsed }) => {
  const [login, setLogin] = useRecoilState(loginState);
  const [workspace, setWorkspace] = useRecoilState(workspacestate);
  const { theme, setTheme, resolvedTheme } = useTheme();
  const mail = useMailSummary();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [docsEnabled, setDocsEnabled] = useState(false);
  const [alliesEnabled, setAlliesEnabled] = useState(false);
  const [sessionsEnabled, setSessionsEnabled] = useState(false);
  const [noticesEnabled, setNoticesEnabled] = useState(false);
  const [resignationsEnabled, setResignationsEnabled] = useState(false);
  const [recommendationsEnabled, setRecommendationsEnabled] = useState(false);
  const [policiesEnabled, setPoliciesEnabled] = useState(false);
  const [applicationsEnabled, setApplicationsEnabled] = useState(false);
  const [pendingPolicyCount, setPendingPolicyCount] = useState(0);
  const [pendingNoticesCount, setPendingNoticesCount] = useState(0);
  const [pendingResignationsCount, setPendingResignationsCount] = useState(0);
  const [pendingRecommendationCount, setPendingRecommendationCount] = useState(0);
  const [pendingApplicationsCount, setPendingApplicationsCount] = useState(0);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [mobileMoreVisible, setMobileMoreVisible] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [safeAreaBottom, setSafeAreaBottom] = useState(0);
  const workspaceListboxWrapperRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsStandalone(true);
    }
    const vv = (window as any).visualViewport as VisualViewport | undefined;

    const applyVisualViewport = () => {
      if (!vv || !navRef.current) return;
      const offsetY = window.innerHeight - vv.height - vv.offsetTop;
      navRef.current.style.transform = `translateY(${offsetY}px) translateZ(0)`;
    };

    if (vv) {
      vv.addEventListener('resize', applyVisualViewport);
      vv.addEventListener('scroll', applyVisualViewport);
      applyVisualViewport();
    }

    const readSafeArea = () => {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;bottom:0;left:0;width:1px;height:env(safe-area-inset-bottom,0px);pointer-events:none;visibility:hidden;';
      document.body.appendChild(el);
      setSafeAreaBottom(el.getBoundingClientRect().height);
      document.body.removeChild(el);
    };
    readSafeArea();
    window.addEventListener('resize', readSafeArea);

    return () => {
      window.removeEventListener('resize', readSafeArea);
      if (vv) {
        vv.removeEventListener('resize', applyVisualViewport);
        vv.removeEventListener('scroll', applyVisualViewport);
      }
    };
  }, []);

  const openMoreSheet = () => {
    setMobileMoreOpen(true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setMobileMoreVisible(true));
    });
  };

  const closeMoreSheet = () => {
    setMobileMoreVisible(false);
    setTimeout(() => setMobileMoreOpen(false), 300);
  };

  useEffect(() => {
    if (isMobileMenuOpen) document.body.classList.add('overflow-hidden');
    else document.body.classList.remove('overflow-hidden');
    return () => document.body.classList.remove('overflow-hidden');
  }, [isMobileMenuOpen]);

  const navBadgeCount = (pageName: string) => {
    if (pageName === 'Policies') return pendingPolicyCount;
    if (pageName === 'Notices') return pendingNoticesCount + pendingResignationsCount;
    if (pageName === 'Recommendations') return pendingRecommendationCount;
    if (pageName === 'Applications') return pendingApplicationsCount;
    return 0;
  };

  const pages: {
    name: string;
    href: string;
    icon: React.ElementType;
    filledIcon?: React.ElementType;
    accessible?: boolean;
  }[] = [
    {
      name: 'Home',
      href: `/workspace/${workspace.groupId}`,
      icon: IconHome,
      filledIcon: IconHomeFilled,
    },
    {
      name: 'Wall',
      href: `/workspace/${workspace.groupId}/wall`,
      icon: IconMessage2,
      filledIcon: IconMessage2Filled,
      accessible: workspace.yourPermission.includes('view_wall'),
    },
    {
      name: 'Activity',
      href: `/workspace/${workspace.groupId}/activity`,
      icon: IconClipboardList,
      filledIcon: IconClipboardListFilled,
      accessible: true,
    },
    {
      name: 'Quotas',
      href: `/workspace/${workspace.groupId}/quotas`,
      icon: IconTarget,
      accessible: true,
    },
    ...(noticesEnabled
      ? [
          {
            name: 'Notices',
            href: `/workspace/${workspace.groupId}/notices`,
            icon: IconClock,
            filledIcon: IconClockFilled,
            accessible: true,
          },
        ]
      : []),
    ...(alliesEnabled
      ? [
          {
            name: 'Alliances',
            href: `/workspace/${workspace.groupId}/alliances`,
            icon: IconRosetteDiscountCheck,
            filledIcon: IconRosetteDiscountCheckFilled,
            accessible: true,
          },
        ]
      : []),
    ...(sessionsEnabled
      ? [
          {
            name: 'Sessions',
            href: `/workspace/${workspace.groupId}/sessions`,
            icon: IconBell,
            filledIcon: IconBellFilled,
            accessible: true,
          },
        ]
      : []),
    {
      name: 'Staff',
      href: `/workspace/${workspace.groupId}/views`,
      icon: IconUser,
      filledIcon: IconUserFilled,
      accessible: workspace.yourPermission.includes('view_members'),
    },
    ...(docsEnabled
      ? [
          {
            name: 'Docs',
            href: `/workspace/${workspace.groupId}/docs`,
            icon: IconFileText,
            filledIcon: IconFileTextFilled,
            accessible: true,
          },
        ]
      : []),
    ...(policiesEnabled
      ? [
          {
            name: 'Policies',
            href: `/workspace/${workspace.groupId}/policies`,
            icon: IconShield,
            filledIcon: IconShieldFilled,
            accessible: true,
          },
        ]
      : []),
    ...(applicationsEnabled
      ? [
          {
            name: 'Applications',
            href: `/workspace/${workspace.groupId}/applications`,
            icon: IconClipboardList,
            filledIcon: IconClipboardListFilled,
            accessible: true,
          },
        ]
      : []),
    ...(recommendationsEnabled &&
    (workspace.yourPermission?.includes('recommend_promotions') ||
      workspace.yourPermission?.includes('manage_recommendations') ||
      workspace.yourPermission?.includes('admin'))
      ? [
          {
            name: 'Recommendations',
            href: `/workspace/${workspace.groupId}/recommendations`,
            icon: IconArrowUp,
            accessible: true,
          },
        ]
      : []),

    {
      name: 'Settings',
      href: `/workspace/${workspace.groupId}/settings`,
      icon: IconSettings,
      filledIcon: IconSettingsFilled,
      accessible: [
        'admin',
        'workspace_customisation',
        'reset_activity',
        'manage_features',
        'manage_apikeys',
        'view_audit_logs',
      ].some((perm) => workspace.yourPermission.includes(perm)),
    },
    {
      name: 'My Profile',
      href: `/workspace/${workspace.groupId}/profile/${login.userId}`,
      icon: IconUser,
      accessible: true,
    },
  ];

  const visiblePages = pages.filter((p) => p.accessible === undefined || p.accessible);
  const bottomBarPages = visiblePages.slice(0, 4);
  const morePages = visiblePages.slice(4);

  const gotopage = (page: string) => {
    router.push(page);
    setIsMobileMenuOpen(false);
    closeMoreSheet();
  };

  const logout = async () => {
    await axios.post('/api/auth/logout');
    setLogin({
      userId: 1,
      username: '',
      displayname: '',
      canMakeWorkspace: false,
      thumbnail: '',
      workspaces: [],
      isOwner: false,
      isFirstLogin: false,
      hasPassword: false,
    });
    router.push('/login');
  };

  const toggleTheme = () => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  };

  useEffect(() => {
    fetch(`/api/workspace/${workspace.groupId}/settings/general/configuration`)
      .then((res) => res.json())
      .then((data) => {
        setDocsEnabled(data.value?.guides?.enabled ?? false);
        setAlliesEnabled(data.value?.allies?.enabled ?? false);
        setSessionsEnabled(data.value?.sessions?.enabled ?? false);
        setNoticesEnabled(data.value?.notices?.enabled ?? false);
        setResignationsEnabled(data.value?.resignations?.enabled ?? false);
        setPoliciesEnabled(data.value?.policies?.enabled ?? false);
        setRecommendationsEnabled(data.value?.recommendations?.enabled ?? false);
        setApplicationsEnabled(data.value?.applications?.enabled ?? false);
      })
      .catch(() => setDocsEnabled(false));
  }, [workspace.groupId]);

  useEffect(() => {
    if (policiesEnabled) {
      fetch(`/api/workspace/${workspace.groupId}/policies/pending`)
        .then((res) => res.json())
        .then((data) => data.success && setPendingPolicyCount(data.count))
        .catch(() => setPendingPolicyCount(0));
    }
  }, [workspace.groupId, policiesEnabled]);

  useEffect(() => {
    if (
      recommendationsEnabled &&
      (workspace.yourPermission?.includes('manage_recommendations') ||
        workspace.yourPermission?.includes('admin'))
    ) {
      fetch(`/api/workspace/${workspace.groupId}/recommendations?count=pending`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setPendingRecommendationCount(data.count || 0);
          }
        })
        .catch(() => setPendingRecommendationCount(0));
    } else {
      setPendingRecommendationCount(0);
    }
  }, [workspace.groupId, recommendationsEnabled, workspace.yourPermission]);

  useEffect(() => {
    if (
      applicationsEnabled &&
      (workspace.yourPermission?.includes('applications.view') ||
        workspace.yourPermission?.includes('applications.review') ||
        workspace.yourPermission?.includes('applications.manage') ||
        workspace.yourPermission?.includes('admin'))
    ) {
      fetch(`/api/workspace/${workspace.groupId}/applications/count`)
        .then((res) => res.json())
        .then((data) => data.success && setPendingApplicationsCount(data.pending || 0))
        .catch(() => setPendingApplicationsCount(0));
    } else {
      setPendingApplicationsCount(0);
    }
  }, [workspace.groupId, applicationsEnabled, workspace.yourPermission]);

  useEffect(() => {
    if (
      noticesEnabled &&
      (workspace.yourPermission?.includes('approve_notices') ||
        workspace.yourPermission?.includes('manage_notices') ||
        workspace.yourPermission?.includes('admin'))
    ) {
      fetch(`/api/workspace/${workspace.groupId}/activity/notices/count`)
        .then((res) => res.json())
        .then((data) => data.success && setPendingNoticesCount(data.count || 0))
        .catch(() => setPendingNoticesCount(0));
    }
  }, [workspace.groupId, noticesEnabled, workspace.yourPermission]);

  useEffect(() => {
    if (
      noticesEnabled &&
      resignationsEnabled &&
      (workspace.yourPermission?.includes('approve_resignations') ||
        workspace.yourPermission?.includes('manage_resignations') ||
        workspace.yourPermission?.includes('admin'))
    ) {
      fetch(`/api/workspace/${workspace.groupId}/resignations/count`)
        .then((res) => res.json())
        .then((data) => data.success && setPendingResignationsCount(data.count || 0))
        .catch(() => setPendingResignationsCount(0));
    } else {
      setPendingResignationsCount(0);
    }
  }, [workspace.groupId, noticesEnabled, resignationsEnabled, workspace.yourPermission]);

  return (
    <>
      <div
        className={clsx(
          'hidden fixed lg:static top-0 left-0 h-screen z-[99999] flex-col transition-[transform,width] duration-300 ease-out',
          !isStandalone && 'lg:flex',
          isCollapsed ? 'w-[72px]' : 'w-56',
        )}
      >
        <aside
          className={clsx('h-full flex flex-col flex-1 min-w-0', 'bg-zinc-50 dark:bg-zinc-950')}
        >
          <div className='flex flex-col h-full min-h-0 py-4 px-3 pb-4'>
            <div className='shrink-0 overflow-visible px-0'>
              <Listbox
                value={workspace.groupId}
                onChange={(id) => {
                  const selected = login.workspaces?.find((ws) => ws.groupId === id);
                  if (selected) {
                    setWorkspace({
                      ...workspace,
                      groupId: selected.groupId,
                      groupName: selected.groupName,
                      groupThumbnail: selected.groupThumbnail,
                      customName: selected.customName,
                    });
                    router.push(`/workspace/${selected.groupId}`);
                  }
                }}
              >
                <div
                  className='relative'
                  ref={workspaceListboxWrapperRef}
                >
                  <Listbox.Button
                    className={clsx(
                      'w-full flex items-center gap-3 rounded-2xl p-2.5 transition-colors duration-200 outline-none',
                      'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60',
                      isCollapsed && 'justify-center p-2',
                    )}
                  >
                    <span
                      className={clsx(
                        'flex shrink-0 overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800',
                        isCollapsed ? 'w-9 h-9' : 'w-10 h-10',
                      )}
                    >
                      <img
                        src={highResGroupLogo(workspace.groupThumbnail)}
                        alt=''
                        width={isCollapsed ? 36 : 40}
                        height={isCollapsed ? 36 : 40}
                        className='h-full w-full object-contain'
                      />
                    </span>
                    {!isCollapsed && (
                      <>
                        <div className='flex-1 min-w-0 text-left'>
                          <p className='text-sm font-semibold truncate text-zinc-900 dark:text-white'>
                            {resolveWorkspaceName(
                              login?.workspaces?.find((ws) => ws.groupId === workspace.groupId)
                                ?.customName,
                              workspace.groupName,
                            )}
                          </p>
                          <p className='text-[11px] text-zinc-500 dark:text-zinc-400 truncate'>
                            Workspace
                          </p>
                        </div>
                        <IconChevronDown
                          className='w-4 h-4 text-zinc-400 shrink-0'
                          stroke={1.5}
                        />
                      </>
                    )}
                  </Listbox.Button>
                  <Listbox.Options className='absolute top-full left-0 mt-1.5 py-2 rounded-2xl w-max min-w-[14rem] max-w-[18rem] max-h-[min(20rem,60vh)] overflow-y-auto z-50 bg-white/90 dark:bg-zinc-900/95 backdrop-blur-xl shadow-lg shadow-zinc-200/50 dark:shadow-zinc-950/50 border border-zinc-200/50 dark:border-zinc-800/80'>
                    <button
                      type='button'
                      onClick={() => {
                        workspaceListboxWrapperRef.current?.querySelector('button')?.click();
                        router.push('/');
                      }}
                      className='w-full flex items-center gap-3 px-3 py-2.5 text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 rounded-xl mx-2 transition-colors duration-150'
                    >
                      <IconChevronLeft
                        className='w-4 h-4 shrink-0'
                        stroke={1.5}
                      />
                      Back to menu
                    </button>
                    <div className='my-1.5 mx-2 h-px bg-zinc-200/80 dark:bg-zinc-700/60' />
                    {login?.workspaces && login.workspaces.length > 1 ? (
                      login.workspaces
                        .filter((ws) => ws.groupId !== workspace.groupId)
                        .map((ws) => (
                          <Listbox.Option
                            key={ws.groupId}
                            value={ws.groupId}
                            className={({ active }) =>
                              clsx(
                                'flex items-center gap-3 px-3 py-2.5 mx-2 rounded-xl cursor-pointer transition-colors duration-150',
                                active && 'bg-zinc-100/80 dark:bg-zinc-800/60',
                              )
                            }
                          >
                            {({ selected }) => (
                              <>
                                <img
                                  src={highResGroupLogo(ws.groupThumbnail, '/placeholder.svg')}
                                  alt=''
                                  className='w-8 h-8 rounded-lg object-cover shrink-0'
                                />
                                <span className='flex-1 min-w-0 truncate text-sm text-zinc-800 dark:text-zinc-200'>
                                  {resolveWorkspaceName(ws.customName, ws.groupName)}
                                </span>
                                {selected && (
                                  <IconCheck
                                    className='w-4 h-4 text-[color:rgb(var(--group-theme))] shrink-0'
                                    stroke={2}
                                  />
                                )}
                              </>
                            )}
                          </Listbox.Option>
                        ))
                    ) : (
                      <div className='px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap'>
                        No other workspaces
                      </div>
                    )}
                  </Listbox.Options>
                </div>
              </Listbox>
            </div>

            <nav className='flex-1 mt-5 space-y-0.5 min-h-0 overflow-y-auto overflow-x-hidden'>
              {visiblePages.map((page) => {
                const isActive =
                  router.asPath === page.href.replace('[id]', workspace.groupId.toString());
                const IconComponent = isActive ? page.filledIcon || page.icon : page.icon;
                const badge = navBadgeCount(page.name);
                return (
                  <button
                    key={page.name}
                    type='button'
                    onClick={() => gotopage(page.href)}
                    className={clsx(
                      'w-full flex items-center gap-2.5 rounded-xl py-2 px-2.5 text-left outline-none select-none transition-all duration-150',
                      isActive
                        ? 'bg-[color:rgb(var(--group-theme)/0.08)] text-[color:rgb(var(--group-theme))] font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/50',
                      isCollapsed && 'justify-center px-2 relative',
                    )}
                    style={{ WebkitTapHighlightColor: 'transparent' }}
                  >
                    <IconComponent
                      className={clsx('w-[18px] h-[18px] shrink-0', isActive && 'drop-shadow-sm')}
                      stroke={isActive ? 2 : 1.75}
                    />
                    {!isCollapsed && (
                      <span className='flex-1 truncate text-[13px]'>{page.name}</span>
                    )}
                    {!isCollapsed && badge > 0 && (
                      <span className='min-w-[1.25rem] h-4.5 px-1.5 py-0.5 rounded-full bg-[color:rgb(var(--group-theme))] text-white text-[10px] font-semibold flex items-center justify-center leading-none'>
                        {badge}
                      </span>
                    )}
                    {isCollapsed && badge > 0 && (
                      <span className='absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[color:rgb(var(--group-theme))] text-white text-[8px] font-bold flex items-center justify-center'>
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className='shrink-0 mt-auto pt-3 flex flex-col gap-1.5 overflow-visible'>
              <button
                type='button'
                onClick={() => setIsCollapsed(!isCollapsed)}
                className='hidden lg:flex items-center justify-center rounded-xl py-1.5 text-zinc-400 dark:text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 transition-colors outline-none w-full'
                aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <IconChevronLeft
                  className={clsx(
                    'w-3.5 h-3.5 transition-transform duration-300',
                    isCollapsed && 'rotate-180',
                  )}
                  stroke={2}
                />
              </button>

              <Menu
                as='div'
                className='relative'
              >
                <Menu.Button
                  className={clsx(
                    'w-full flex items-center gap-3 rounded-2xl p-2.5 outline-none transition-colors duration-200',
                    'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60',
                    isCollapsed && 'justify-center p-2',
                  )}
                >
                  <img
                    src={login?.thumbnail || '/placeholder.svg'}
                    alt=''
                    className={clsx(
                      'rounded-xl object-cover shrink-0',
                      isCollapsed ? 'w-9 h-9' : 'w-10 h-10',
                    )}
                  />
                  {!isCollapsed && (
                    <>
                      <div className='flex-1 min-w-0 text-left'>
                        <p className='text-sm font-semibold truncate text-zinc-900 dark:text-white'>
                          {login?.displayname}
                        </p>
                        <p className='text-[11px] text-zinc-500 dark:text-zinc-400 truncate'>
                          Account
                        </p>
                      </div>
                      <IconChevronDown
                        className='w-4 h-4 text-zinc-400 shrink-0'
                        stroke={1.5}
                      />
                    </>
                  )}
                </Menu.Button>
                <Menu.Items className='absolute bottom-full left-0 z-50 mb-2 w-60 origin-bottom rounded-2xl bg-white p-1.5 shadow-[0_8px_30px_rgb(0,0,0,0.08)] focus:outline-none dark:bg-zinc-900 dark:shadow-zinc-950/50'>
                  <div className='flex items-center gap-3 px-2.5 py-2.5'>
                    <img
                      src={login?.thumbnail || '/placeholder.svg'}
                      alt=''
                      className='h-9 w-9 shrink-0 rounded-full object-cover'
                    />
                    <div className='min-w-0 flex-1'>
                      <p className='truncate text-sm font-semibold leading-tight text-zinc-900 dark:text-white'>
                        {login?.displayname}
                      </p>
                      <p className='truncate text-[11px] leading-tight text-zinc-400 dark:text-zinc-500'>
                        @{login?.username}
                      </p>
                    </div>
                  </div>

                  <div className='space-y-0.5 px-0.5 pb-0.5'>
                    {mail.enabled && (
                      <Menu.Item>
                        {({ active }) => (
                          <button
                            type='button'
                            onClick={() => router.push('/mail')}
                            className={clsx(
                              'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors',
                              active
                                ? 'bg-zinc-100 text-zinc-900 dark:bg-white/5 dark:text-white'
                                : 'text-zinc-700 dark:text-zinc-300',
                            )}
                          >
                            <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400'>
                              <IconMail
                                className='h-3.5 w-3.5'
                                stroke={1.75}
                              />
                            </span>
                            <span className='min-w-0 flex-1'>Mail</span>
                            {mail.unread > 0 && (
                              <span className='rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary'>
                                {mail.unread}
                              </span>
                            )}
                          </button>
                        )}
                      </Menu.Item>
                    )}

                    <Menu.Item>
                      {({ active }) => (
                        <button
                          type='button'
                          onClick={() => router.push('/settings')}
                          className={clsx(
                            'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors',
                            active
                              ? 'bg-zinc-100 text-zinc-900 dark:bg-white/5 dark:text-white'
                              : 'text-zinc-700 dark:text-zinc-300',
                          )}
                        >
                          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400'>
                            <IconUserCog
                              className='h-3.5 w-3.5'
                              stroke={1.75}
                            />
                          </span>
                          Account settings
                        </button>
                      )}
                    </Menu.Item>

                    <Menu.Item>
                      {({ active }) => (
                        <button
                          type='button'
                          onClick={toggleTheme}
                          className={clsx(
                            'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors',
                            active
                              ? 'bg-zinc-100 text-zinc-900 dark:bg-white/5 dark:text-white'
                              : 'text-zinc-700 dark:text-zinc-300',
                          )}
                        >
                          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 dark:bg-white/5 dark:text-zinc-400'>
                            {resolvedTheme === 'dark' ? (
                              <IconSun
                                className='h-3.5 w-3.5'
                                stroke={1.75}
                              />
                            ) : (
                              <IconMoon
                                className='h-3.5 w-3.5'
                                stroke={1.75}
                              />
                            )}
                          </span>
                          {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
                        </button>
                      )}
                    </Menu.Item>

                    <Menu.Item>
                      {({ active }) => (
                        <button
                          type='button'
                          onClick={logout}
                          className={clsx(
                            'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-red-600 transition-colors dark:text-red-400',
                            active && 'bg-red-500/10',
                          )}
                        >
                          <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-500 dark:text-red-400'>
                            <IconLogout
                              className='h-3.5 w-3.5'
                              stroke={1.75}
                            />
                          </span>
                          Sign out
                        </button>
                      )}
                    </Menu.Item>
                  </div>
                </Menu.Items>
              </Menu>
            </div>
          </div>
        </aside>
      </div>
      <nav
        ref={navRef}
        className={clsx(
          'fixed bottom-0 inset-x-0 z-[99990]',
          'bg-zinc-50/90 dark:bg-zinc-950/90 backdrop-blur-xl',
          'border-t border-zinc-200/60 dark:border-zinc-800/60',
          isStandalone ? 'flex flex-col' : 'lg:hidden flex flex-col',
        )}
        style={{
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <div className='flex items-stretch h-16 w-full'>
          {bottomBarPages.map((page) => {
            const isActive =
              router.asPath === page.href.replace('[id]', workspace.groupId.toString());
            const IconComponent = isActive ? page.filledIcon || page.icon : page.icon;
            const hasBadge = navBadgeCount(page.name) > 0;
            const badgeCount = navBadgeCount(page.name);

            return (
              <button
                key={page.name}
                type='button'
                onClick={() => gotopage(page.href)}
                style={{ WebkitTapHighlightColor: 'transparent' }}
                className={clsx(
                  'flex-1 flex flex-col items-center justify-center gap-1 relative outline-none select-none transition-colors duration-150',
                  isActive
                    ? 'text-[color:rgb(var(--group-theme))]'
                    : 'text-zinc-400 dark:text-zinc-500 active:text-zinc-600 dark:active:text-zinc-300',
                )}
              >
                <div className='relative'>
                  <IconComponent
                    className='w-6 h-6'
                    stroke={1.5}
                  />
                  {hasBadge && (
                    <span className='absolute -top-1 -right-1.5 min-w-[1rem] h-4 px-0.5 rounded-full bg-[color:rgb(var(--group-theme))] text-white text-[9px] font-bold flex items-center justify-center leading-none'>
                      {badgeCount}
                    </span>
                  )}
                </div>
                <span
                  className={clsx(
                    'text-[10px] font-medium leading-none',
                    isActive ? 'opacity-100' : 'opacity-70',
                  )}
                >
                  {page.name}
                </span>
                {isActive && (
                  <span className='absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-[color:rgb(var(--group-theme))]' />
                )}
              </button>
            );
          })}

          <button
            type='button'
            onClick={openMoreSheet}
            style={{ WebkitTapHighlightColor: 'transparent' }}
            aria-label='Open menu'
            className={clsx(
              'flex-1 flex flex-col items-center justify-center gap-1 relative outline-none select-none transition-colors duration-150',
              mobileMoreOpen
                ? 'text-[color:rgb(var(--group-theme))]'
                : 'text-zinc-400 dark:text-zinc-500 active:text-zinc-600 dark:active:text-zinc-300',
            )}
          >
            <span
              className={clsx(
                'relative flex items-center justify-center rounded-full transition-all duration-200',
                'ring-2 ring-zinc-50 dark:ring-zinc-950',
                mobileMoreOpen
                  ? 'ring-offset-2 ring-offset-[color:rgb(var(--group-theme))]'
                  : 'ring-offset-2 ring-offset-transparent',
              )}
            >
              <img
                src={login?.thumbnail || '/default-avatar.jpg'}
                alt=''
                className='w-6 h-6 rounded-full object-cover bg-zinc-200 dark:bg-zinc-700'
              />
            </span>
            <span
              className={clsx(
                'text-[10px] font-medium leading-none',
                mobileMoreOpen ? 'opacity-100' : 'opacity-70',
              )}
            >
              Menu
            </span>
            {mobileMoreOpen && (
              <span className='absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-[color:rgb(var(--group-theme))]' />
            )}
          </button>
        </div>
      </nav>
      <div
        className={clsx(isStandalone ? 'block' : 'lg:hidden block')}
        style={{ height: '64px' }}
      />
      {mobileMoreOpen && (
        <>
          <div
            className={clsx(
              'fixed inset-0 z-[99995] bg-black/30 backdrop-blur-sm',
              'transition-opacity duration-300 ease-out',
              mobileMoreVisible ? 'opacity-100' : 'opacity-0',
            )}
            onClick={closeMoreSheet}
            aria-hidden
          />

          <div
            className={clsx(
              'fixed bottom-0 inset-x-0 z-[99999]',
              'bg-white dark:bg-zinc-900 rounded-t-3xl shadow-2xl',
              'transition-transform duration-300 ease-out',
              mobileMoreVisible ? 'translate-y-0' : 'translate-y-full',
            )}
            style={{
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              WebkitTransform: mobileMoreVisible
                ? 'translateY(0) translateZ(0)'
                : 'translateY(100%) translateZ(0)',
              transform: mobileMoreVisible
                ? 'translateY(0) translateZ(0)'
                : 'translateY(100%) translateZ(0)',
            }}
          >
            <div className='pt-3 pb-1 flex justify-center'>
              <div className='w-10 h-1 rounded-full bg-zinc-200 dark:bg-zinc-700' />
            </div>

            <div className='px-3 pt-2 pb-3 border-b border-zinc-100 dark:border-zinc-800 space-y-2'>
              <div className='flex items-center gap-3 px-2 py-1.5'>
                <img
                  src={login?.thumbnail || '/default-avatar.jpg'}
                  alt=''
                  className='w-10 h-10 rounded-full object-cover shrink-0 bg-zinc-200 dark:bg-zinc-700 ring-2 ring-zinc-100 dark:ring-zinc-800'
                />
                <div className='flex-1 min-w-0'>
                  <p className='text-sm font-semibold text-zinc-900 dark:text-white truncate leading-tight'>
                    {login?.displayname}
                  </p>
                  <p className='text-[11px] text-zinc-400 dark:text-zinc-500 truncate leading-tight'>
                    @{login?.username}
                  </p>
                </div>
              </div>

              <MobileWorkspaceSwitcher
                login={login}
                workspace={workspace}
                onSelect={(ws) => {
                  setWorkspace({
                    ...workspace,
                    groupId: ws.groupId,
                    groupName: ws.groupName,
                    groupThumbnail: ws.groupThumbnail,
                    customName: ws.customName,
                  });
                  router.push(`/workspace/${ws.groupId}`);
                  closeMoreSheet();
                }}
                onGoHome={() => {
                  closeMoreSheet();
                  router.push('/');
                }}
              />
            </div>

            {morePages.length > 0 && (
              <div className='px-3 pt-3 pb-1'>
                <p className='px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500'>
                  Pages
                </p>
                <div className='grid grid-cols-2 gap-1.5'>
                  {morePages.map((page) => {
                    const isActive =
                      router.asPath === page.href.replace('[id]', workspace.groupId.toString());
                    const IconComponent = isActive ? page.filledIcon || page.icon : page.icon;
                    const hasBadge = navBadgeCount(page.name) > 0;
                    const badgeCount = navBadgeCount(page.name);

                    return (
                      <button
                        key={page.name}
                        type='button'
                        onClick={() => gotopage(page.href)}
                        style={{ WebkitTapHighlightColor: 'transparent' }}
                        className={clsx(
                          'flex items-center gap-3 rounded-2xl pl-2 pr-3 py-2 text-left transition-colors duration-150 select-none outline-none',
                          isActive
                            ? 'bg-[color:rgb(var(--group-theme)/0.1)]'
                            : 'hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 active:bg-zinc-100 dark:active:bg-zinc-800',
                        )}
                      >
                        <span
                          className={clsx(
                            'relative flex items-center justify-center w-9 h-9 rounded-xl shrink-0 transition-colors',
                            isActive
                              ? 'bg-[color:rgb(var(--group-theme))] text-white'
                              : 'bg-zinc-100 dark:bg-zinc-800/50 text-zinc-500 dark:text-zinc-400',
                          )}
                        >
                          <IconComponent
                            className='w-5 h-5'
                            stroke={1.5}
                          />
                          {hasBadge && (
                            <span className='absolute -top-1 -right-1 min-w-[1rem] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none ring-2 ring-white dark:ring-zinc-900'>
                              {badgeCount}
                            </span>
                          )}
                        </span>
                        <span
                          className={clsx(
                            'flex-1 text-[15px] font-medium truncate',
                            isActive
                              ? 'text-[color:rgb(var(--group-theme))]'
                              : 'text-zinc-800 dark:text-zinc-200',
                          )}
                        >
                          {page.name}
                        </span>
                        <IconChevronRight
                          className='w-4 h-4 text-zinc-300 dark:text-zinc-600 shrink-0'
                          stroke={2}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className='px-3 pt-2 pb-1'>
              <p className='px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500'>
                Account
              </p>
              <div className='flex flex-col gap-0.5'>
                {mail.enabled && (
                  <button
                    type='button'
                    onClick={() => gotopage('/mail')}
                    style={{ WebkitTapHighlightColor: 'transparent' }}
                    className='flex items-center gap-3 rounded-2xl py-2 pr-3 pl-2 text-left outline-none transition-colors duration-150 select-none hover:bg-zinc-100/80 active:bg-zinc-100 dark:hover:bg-zinc-800/60 dark:active:bg-zinc-800'
                  >
                    <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400'>
                      <IconMail
                        className='h-5 w-5'
                        stroke={1.5}
                      />
                    </span>
                    <span className='flex-1 text-[15px] font-medium text-zinc-800 dark:text-zinc-200'>
                      Mail
                    </span>
                    {mail.unread > 0 && (
                      <span className='rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary'>
                        {mail.unread}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type='button'
                  onClick={() => gotopage('/settings')}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                  className='flex items-center gap-3 rounded-2xl py-2 pr-3 pl-2 text-left outline-none transition-colors duration-150 select-none hover:bg-zinc-100/80 active:bg-zinc-100 dark:hover:bg-zinc-800/60 dark:active:bg-zinc-800'
                >
                  <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400'>
                    <IconUserCog
                      className='h-5 w-5'
                      stroke={1.5}
                    />
                  </span>
                  <span className='flex-1 text-[15px] font-medium text-zinc-800 dark:text-zinc-200'>
                    Account settings
                  </span>
                </button>
                <button
                  type='button'
                  onClick={toggleTheme}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                  className='flex items-center gap-3 rounded-2xl py-2 pr-3 pl-2 text-left outline-none transition-colors duration-150 select-none hover:bg-zinc-100/80 active:bg-zinc-100 dark:hover:bg-zinc-800/60 dark:active:bg-zinc-800'
                >
                  <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400'>
                    {resolvedTheme === 'dark' ? (
                      <IconSun
                        className='h-5 w-5'
                        stroke={1.5}
                      />
                    ) : (
                      <IconMoon
                        className='h-5 w-5'
                        stroke={1.5}
                      />
                    )}
                  </span>
                  <span className='flex-1 text-[15px] font-medium text-zinc-800 dark:text-zinc-200'>
                    {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
                  </span>
                </button>
                <button
                  type='button'
                  onClick={logout}
                  style={{ WebkitTapHighlightColor: 'transparent' }}
                  className='flex items-center gap-3 rounded-2xl py-2 pr-3 pl-2 text-left outline-none transition-colors duration-150 select-none hover:bg-red-50/80 active:bg-red-100/80 dark:hover:bg-red-950/30 dark:active:bg-red-950/50'
                >
                  <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-500 dark:text-red-400'>
                    <IconLogout
                      className='h-5 w-5'
                      stroke={1.5}
                    />
                  </span>
                  <span className='flex-1 text-[15px] font-medium text-red-600 dark:text-red-400'>
                    Logout
                  </span>
                </button>
              </div>
            </div>

            <div className='h-4' />
          </div>
        </>
      )}
    </>
  );
};

export default Sidebar;
