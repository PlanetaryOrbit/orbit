import { loginState, workspacestate } from '@/state';
import { role } from '@/utils/database';
import { Disclosure, Transition, Listbox, Dialog } from '@headlessui/react';
import {
  IconCheck,
  IconChevronDown,
  IconPlus,
  IconCircleMinus,
  IconAlertCircle,
  IconSearch,
  IconChevronLeft,
  IconChevronRight,
} from '@tabler/icons-react';
import axios from 'axios';
import clsx from 'clsx';
import React, { FC, Fragment, useMemo } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { useRecoilState } from 'recoil';

type Props = {
  users: any[];
  roles: role[];
};

type form = {
  username: string;
};

const USERS_PER_PAGE = 25;

const Button: FC<Props> = (props) => {
  const [workspace, setWorkspace] = useRecoilState(workspacestate);
  const [users, setUsers] = React.useState(props.users);
  const [login, setLogin] = useRecoilState(loginState);
  const [showRemoveModal, setShowRemoveModal] = React.useState(false);
  const [userToRemove, setUserToRemove] = React.useState<number | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [currentPages, setCurrentPages] = React.useState<Record<string, number>>({});

  const userForm = useForm<form>();
  const { roles } = props;
  const filteredUsers = useMemo(() => {
    if (!searchQuery.trim()) return users;
    const query = searchQuery.toLowerCase();
    return users.filter(
      (user: any) =>
        user.username?.toLowerCase().includes(query) ||
        user.displayName?.toLowerCase().includes(query),
    );
  }, [users, searchQuery]);

  const getPageForRole = (roleId: string) => currentPages[roleId] || 1;

  const setPageForRole = (roleId: string, page: number) => {
    setCurrentPages((prev) => ({ ...prev, [roleId]: page }));
  };

  const primaryRoleId = (user: any) => {
    const workspaceRoles = Array.isArray(user.roles) ? [...user.roles] : [];
    if (workspaceRoles.length === 0) return null;
    workspaceRoles.sort((a: any, b: any) => (b.position ?? 0) - (a.position ?? 0));
    return workspaceRoles[0]?.id ?? null;
  };

  const getUsersForRole = (roleId: string) => {
    const roleUsers = filteredUsers.filter((user: any) => primaryRoleId(user) === roleId);
    const page = getPageForRole(roleId);
    const start = (page - 1) * USERS_PER_PAGE;
    const end = start + USERS_PER_PAGE;
    return {
      users: roleUsers.slice(start, end),
      total: roleUsers.length,
      totalPages: Math.ceil(roleUsers.length / USERS_PER_PAGE),
      currentPage: page,
    };
  };

  const updateRole = async (id: number, roleid: string) => {
    const userIndex = users.findIndex((user: any) => user.userid === id);
    if (userIndex === -1) return;
    const usi = users;
    const role = roles.find((role: any) => role.id === roleid);
    if (!role) return;
    usi[userIndex].roles = [role];
    setUsers([...usi]);
    await axios.post(`/api/workspace/${workspace.groupId}/settings/users/${id}/update`, {
      role: role.id,
    });
  };

  const removeUser = async (id: number) => {
    if (id === login.userId) {
      if (typeof window !== 'undefined') {
        const toast = (await import('react-hot-toast')).default;
        toast.error('You cannot remove yourself.');
      }
      return;
    }
    const user = users.find((user: any) => user.userid === id);
    if (!user) return;
    setUsers(users.filter((user: any) => user.userid !== id));
    await axios.delete(`/api/workspace/${workspace.groupId}/settings/users/${id}/remove`);
    if (typeof window !== 'undefined') {
      const toast = (await import('react-hot-toast')).default;
      toast.success('User removed successfully.');
    }
  };

  const addUser = async () => {
    const user = await axios
      .post(`/api/workspace/${workspace.groupId}/settings/users/add`, {
        username: userForm.getValues().username,
      })
      .catch((err) => {
        userForm.setError('username', {
          type: 'custom',
          message: err.response.data.error,
        });
      });
    if (!user) return;
    userForm.clearErrors();
    setUsers([...users, user.data.user]);
  };

  return (
    <div className='space-y-5'>
      <div className='rounded-2xl bg-white p-4 shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] sm:p-5 dark:bg-zinc-900/70 dark:shadow-zinc-950/30 space-y-4'>
        <div className='space-y-4'>
          <div className='min-w-0'>
            <h3 className='text-sm font-semibold text-zinc-900 dark:text-zinc-100'>Users</h3>
            <p className='mt-0.5 max-w-2xl text-sm text-zinc-500 dark:text-zinc-400'>
              Invite by Roblox username and assign roles per section below.
            </p>
          </div>
          <FormProvider {...userForm}>
            <div className='flex flex-col gap-2 sm:flex-row sm:items-start'>
              <div className='relative min-w-0 flex-1'>
                <input
                  {...userForm.register('username')}
                  placeholder='Roblox username'
                  autoComplete='off'
                  className={clsx(
                    'w-full rounded-xl border-0 bg-zinc-100 px-3 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:ring-2 focus:ring-primary/30 dark:bg-white/5 dark:text-white dark:placeholder:text-zinc-500',
                    userForm.formState.errors.username && 'ring-2 ring-red-500/70',
                  )}
                />
                {userForm.formState.errors.username && (
                  <p className='absolute top-full left-0 mt-1 text-xs text-red-500'>
                    {userForm.formState.errors.username.message as string}
                  </p>
                )}
              </div>
              <button
                type='button'
                onClick={addUser}
                className='inline-flex items-center justify-center rounded-xl bg-primary px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-primary/90'
              >
                <IconPlus
                  size={16}
                  className='mr-1.5 shrink-0'
                />
                Add User
              </button>
            </div>
          </FormProvider>
        </div>

        <div className='relative'>
          <div className='pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3'>
            <IconSearch
              size={16}
              className='text-zinc-400'
            />
          </div>
          <input
            type='search'
            placeholder='Search by username or display name…'
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPages({});
            }}
            className='w-full rounded-xl border-0 bg-zinc-100 py-2 pr-3 pl-9 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:ring-2 focus:ring-primary/30 dark:bg-white/5 dark:text-white dark:placeholder:text-zinc-500'
          />
        </div>
      </div>

      <div className='space-y-3'>
        {roles.map((role) => {
          const { users: roleUsers, total, totalPages, currentPage } = getUsersForRole(role.id);
          const allRoleUsers = filteredUsers.filter((user: any) => primaryRoleId(user) === role.id);

          return (
            <Disclosure
              as='div'
              key={role.id}
              className='overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:bg-zinc-900/70 dark:shadow-zinc-950/30'
            >
              {({ open }) => (
                <>
                  <Disclosure.Button className='w-full px-4 py-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 rounded-xl'>
                    <div className='flex items-center justify-between gap-3'>
                      <div className='flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5'>
                        <span className='text-sm font-semibold text-zinc-900 dark:text-white'>
                          {role.name}
                        </span>
                        <span className='text-xs tabular-nums text-zinc-500 dark:text-zinc-400'>
                          {total} user{total !== 1 ? 's' : ''}
                        </span>
                      </div>
                      <span
                        className={clsx(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-500 transition-transform dark:bg-white/5 dark:text-zinc-400',
                          open && 'rotate-180',
                        )}
                      >
                        <IconChevronDown
                          className='h-4 w-4'
                          stroke={2}
                        />
                      </span>
                    </div>
                  </Disclosure.Button>

                  <Transition
                    enter='transition duration-100 ease-out'
                    enterFrom='transform scale-95 opacity-0'
                    enterTo='transform scale-100 opacity-100'
                    leave='transition duration-75 ease-out'
                    leaveFrom='transform scale-100 opacity-100'
                    leaveTo='transform scale-95 opacity-0'
                  >
                    <Disclosure.Panel className='px-4 pb-4 pt-1'>
                      {total === 0 ? (
                        <p className='py-3 text-sm text-zinc-500 dark:text-zinc-400'>
                          {searchQuery ? 'No users match your search' : 'No users in this role'}
                        </p>
                      ) : (
                        <div className='space-y-1.5 pt-2'>
                          {roleUsers.map((user: any) => (
                            <div
                              key={user.userid}
                              className='flex flex-col gap-3 overflow-visible rounded-xl bg-zinc-50/80 px-3 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-white/5'
                            >
                              <div className='flex min-w-0 items-center gap-3'>
                                <img
                                  src={user.thumbnail}
                                  alt={user.displayName}
                                  className='h-9 w-9 shrink-0 rounded-full object-cover'
                                />
                                <div className='min-w-0 flex-1'>
                                  <div className='flex flex-wrap items-center gap-2'>
                                    <p className='truncate text-sm font-medium text-zinc-900 dark:text-white'>
                                      {user.displayName}
                                    </p>
                                    {user.workspaceMemberships?.[0]?.isAdmin && (
                                      <span className='inline-flex items-center rounded-md bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-zinc-600 uppercase dark:bg-white/10 dark:text-zinc-300'>
                                        Admin
                                      </span>
                                    )}
                                  </div>
                                  <p className='truncate text-xs text-zinc-500 dark:text-zinc-400'>
                                    @{user.username}
                                  </p>
                                </div>
                              </div>
                              <div className='flex w-full items-center gap-2 sm:w-auto sm:shrink-0 sm:justify-end'>
                                <Listbox
                                  value={user.roles[0].id}
                                  onChange={(value) => updateRole(user.userid, value)}
                                >
                                  <div className='relative min-w-0 flex-1 sm:min-w-[11rem] sm:flex-initial'>
                                    <Listbox.Button
                                      title={user.roles[0].name}
                                      className='relative w-full cursor-pointer rounded-xl bg-white py-2 pr-9 pl-3 text-left text-sm text-zinc-900 outline-none transition focus:ring-2 focus:ring-primary/30 dark:bg-zinc-950/40 dark:text-white'
                                    >
                                      <span className='block truncate'>{user.roles[0].name}</span>
                                      <span className='pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2'>
                                        <IconChevronDown className='h-4 w-4 text-zinc-400' />
                                      </span>
                                    </Listbox.Button>
                                    <Transition
                                      as={React.Fragment}
                                      leave='transition ease-in duration-100'
                                      leaveFrom='opacity-100'
                                      leaveTo='opacity-0'
                                    >
                                      <Listbox.Options className='absolute z-20 mt-1 max-h-60 min-w-full overflow-auto rounded-xl bg-white py-1 text-sm shadow-lg ring-1 ring-zinc-950/5 focus:outline-none dark:bg-zinc-900 dark:ring-white/10 sm:min-w-[11rem]'>
                                        {workspace.roles
                                          .filter((role) => !role.isOwnerRole)
                                          .map((role) => (
                                            <Listbox.Option
                                              key={role.id}
                                              value={role.id}
                                              className={({ active }) =>
                                                clsx(
                                                  'relative cursor-pointer py-2 pr-4 pl-10 select-none',
                                                  active
                                                    ? 'bg-primary/10 text-primary'
                                                    : 'text-zinc-900 dark:text-zinc-100',
                                                )
                                              }
                                            >
                                              {({ selected }) => (
                                                <>
                                                  <span className='block truncate text-sm'>
                                                    {role.name}
                                                  </span>
                                                  {selected ? (
                                                    <span className='absolute inset-y-0 left-0 flex items-center pl-3 text-primary'>
                                                      <IconCheck className='h-5 w-5' />
                                                    </span>
                                                  ) : null}
                                                </>
                                              )}
                                            </Listbox.Option>
                                          ))}
                                      </Listbox.Options>
                                    </Transition>
                                  </div>
                                </Listbox>
                                <button
                                  type='button'
                                  onClick={() => {
                                    setUserToRemove(user.userid);
                                    setShowRemoveModal(true);
                                  }}
                                  disabled={user.workspaceMemberships?.[0]?.isAdmin}
                                  title={
                                    user.workspaceMemberships?.[0]?.isAdmin
                                      ? 'Workspace admins cannot be removed here'
                                      : 'Remove from workspace'
                                  }
                                  className={clsx(
                                    'inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors sm:px-3',
                                    user.workspaceMemberships?.[0]?.isAdmin
                                      ? 'cursor-not-allowed text-zinc-400 opacity-50'
                                      : 'bg-red-500/10 text-red-600 hover:bg-red-500/15 dark:text-red-400',
                                  )}
                                >
                                  <IconCircleMinus
                                    size={16}
                                    className='shrink-0'
                                  />
                                  <span className='hidden sm:inline'>Remove</span>
                                </button>
                              </div>
                            </div>
                          ))}

                          {totalPages > 1 && (
                            <div className='mt-3 flex items-center justify-between pt-3'>
                              <p className='text-sm text-zinc-500 dark:text-zinc-400'>
                                Showing {(currentPage - 1) * USERS_PER_PAGE + 1}-
                                {Math.min(currentPage * USERS_PER_PAGE, total)} of {total} users
                              </p>
                              <div className='flex items-center gap-1'>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPageForRole(role.id, currentPage - 1);
                                  }}
                                  disabled={currentPage === 1}
                                  className={clsx(
                                    'rounded-lg p-1.5 transition-colors',
                                    currentPage === 1
                                      ? 'cursor-not-allowed text-zinc-300 dark:text-zinc-600'
                                      : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/5',
                                  )}
                                >
                                  <IconChevronLeft size={18} />
                                </button>
                                <span className='px-1 text-sm text-zinc-600 dark:text-zinc-300'>
                                  Page {currentPage} of {totalPages}
                                </span>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPageForRole(role.id, currentPage + 1);
                                  }}
                                  disabled={currentPage === totalPages}
                                  className={clsx(
                                    'rounded-lg p-1.5 transition-colors',
                                    currentPage === totalPages
                                      ? 'cursor-not-allowed text-zinc-300 dark:text-zinc-600'
                                      : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/5',
                                  )}
                                >
                                  <IconChevronRight size={18} />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </Disclosure.Panel>
                  </Transition>
                </>
              )}
            </Disclosure>
          );
        })}
      </div>

      <Transition
        appear
        show={showRemoveModal}
        as={Fragment}
      >
        <Dialog
          as='div'
          className='relative z-50'
          onClose={() => setShowRemoveModal(false)}
        >
          <Transition.Child
            as={Fragment}
            enter='ease-out duration-300'
            enterFrom='opacity-0'
            enterTo='opacity-100'
            leave='ease-in duration-200'
            leaveFrom='opacity-100'
            leaveTo='opacity-0'
          >
            <div
              className='fixed inset-0 bg-black/30'
              aria-hidden='true'
            />
          </Transition.Child>

          <div className='fixed inset-0 flex items-center justify-center p-4'>
            <Transition.Child
              as={Fragment}
              enter='ease-out duration-300'
              enterFrom='opacity-0 scale-95'
              enterTo='opacity-100 scale-100'
              leave='ease-in duration-200'
              leaveFrom='opacity-100 scale-100'
              leaveTo='opacity-0 scale-95'
            >
              <Dialog.Panel className='mx-auto max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-zinc-900'>
                <div className='flex items-start'>
                  <div className='shrink-0'>
                    <IconAlertCircle className='h-6 w-6 text-red-500' />
                  </div>
                  <div className='ml-3 w-0 flex-1'>
                    <Dialog.Title
                      as='h3'
                      className='text-lg font-semibold text-zinc-900 dark:text-white'
                    >
                      Remove User
                    </Dialog.Title>
                    <div className='mt-2'>
                      <p className='text-sm text-zinc-600 dark:text-zinc-300'>
                        Are you sure you want to remove this user from the workspace? This action
                        cannot be undone.
                      </p>
                    </div>
                  </div>
                </div>

                <div className='mt-6 flex gap-2'>
                  <button
                    type='button'
                    className='flex-1 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-200/80 dark:bg-white/5 dark:text-zinc-200 dark:hover:bg-white/10'
                    onClick={() => setShowRemoveModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type='button'
                    className='flex-1 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700'
                    onClick={async () => {
                      if (userToRemove) {
                        await removeUser(userToRemove);
                        setShowRemoveModal(false);
                        setUserToRemove(null);
                      }
                    }}
                  >
                    Remove
                  </button>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
};

export default Button;
