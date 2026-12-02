import { workspacestate } from '@/state';
import { Combobox, Disclosure, Transition } from '@headlessui/react';
import { IconCheck, IconChevronDown, IconPlus, IconTrash } from '@tabler/icons-react';
import axios from 'axios';
import clsx from 'clsx';
import { useRouter } from 'next/router';
import React, { FC, Fragment, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useRecoilState } from 'recoil';

export interface DepartmentLead {
  userid: number;
  username: string;
  picture?: string | null;
}

export interface Department {
  id: string;
  name: string;
  color: string | null;
  workspaceGroupId: number;
  leadUserId?: number | null;
  leadUser?: DepartmentLead | null;
  createdAt: string;
  updatedAt: string;
}

type MemberOption = {
  userid: number;
  username: string;
  picture?: string | null;
  displayName?: string;
};

type Props = {
  setDepartments: React.Dispatch<React.SetStateAction<Department[]>>;
  departments: Department[];
  users: MemberOption[];
};

const DepartmentsManager: FC<Props> = ({ departments, setDepartments, users }) => {
  const [workspace] = useRecoilState(workspacestate);
  const router = useRouter();
  const saveTimeouts = useRef<{ [key: string]: NodeJS.Timeout }>({});
  const departmentsRef = useRef(departments);
  departmentsRef.current = departments;
  const [leadQueries, setLeadQueries] = useState<Record<string, string>>({});

  const newDepartment = async () => {
    const res = await axios.post(
      `/api/workspace/${workspace.groupId}/settings/departments/new`,
      {},
    );
    if (res.status === 200) {
      setDepartments([
        ...departments,
        {
          ...res.data.department,
          leadUserId: null,
          leadUser: null,
        },
      ]);
      toast.success('New department created');
    }
  };

  const updateDepartment = async (value: string, id: string) => {
    const index = departments.findIndex((dept) => dept.id === id);
    if (index === -1) return;
    const rdepartments = Object.assign([] as typeof departments, departments);

    rdepartments[index].name = value;
    setDepartments(rdepartments);

    if (saveTimeouts.current[id]) {
      clearTimeout(saveTimeouts.current[id]);
    }
    saveTimeouts.current[id] = setTimeout(() => {
      saveDepartment(id);
    }, 1000);
  };

  const updateDepartmentColor = async (color: string, id: string) => {
    const index = departments.findIndex((dept) => dept.id === id);
    if (index === -1) return;
    const rdepartments = Object.assign([] as typeof departments, departments);
    rdepartments[index].color = color;
    setDepartments(rdepartments);

    if (saveTimeouts.current[id]) {
      clearTimeout(saveTimeouts.current[id]);
    }
    saveTimeouts.current[id] = setTimeout(() => {
      saveDepartment(id);
    }, 1000);
  };

  const updateDepartmentLead = async (lead: MemberOption | null, id: string) => {
    const index = departments.findIndex((dept) => dept.id === id);
    if (index === -1) return;
    const rdepartments = Object.assign([] as typeof departments, departments);
    rdepartments[index].leadUserId = lead ? lead.userid : null;
    rdepartments[index].leadUser = lead
      ? { userid: lead.userid, username: lead.username, picture: lead.picture }
      : null;
    setDepartments(rdepartments);
    setLeadQueries((prev) => ({ ...prev, [id]: '' }));
    await saveDepartment(id, {
      name: rdepartments[index].name,
      color: rdepartments[index].color,
      leadUserId: lead ? lead.userid : null,
    });
  };

  const saveDepartment = async (
    id: string,
    overrides?: {
      name?: string;
      color?: string | null;
      leadUserId?: number | null;
    },
  ) => {
    const current = departmentsRef.current.find((d) => d.id === id);
    if (!current) return;
    const payload = {
      name: overrides?.name ?? current.name,
      color: overrides?.color !== undefined ? overrides.color : current.color,
      leadUserId:
        overrides && 'leadUserId' in overrides
          ? overrides.leadUserId
          : (current.leadUserId ?? null),
    };
    try {
      const res = await axios.post(
        `/api/workspace/${workspace.groupId}/settings/departments/${id}/update`,
        payload,
      );
      if (res.data?.department) {
        setDepartments((prev) =>
          prev.map((dept) =>
            dept.id === id
              ? {
                  ...dept,
                  ...res.data.department,
                  leadUserId: res.data.department.leadUserId ?? null,
                  leadUser: res.data.department.leadUser ?? null,
                }
              : dept,
          ),
        );
      }
      toast.success('Department saved!');
    } catch {
      toast.error('Failed to save department.');
    }
  };

  const deleteDepartment = async (id: string) => {
    const res = axios
      .post(`/api/workspace/${workspace.groupId}/settings/departments/${id}/delete`)
      .then(() => {
        router.reload();
      });
    toast.promise(res, {
      loading: 'Deleting department...',
      success: 'Department deleted!',
      error: 'Error deleting department',
    });
  };

  const filteredMembers = (departmentId: string) => {
    const query = (leadQueries[departmentId] || '').toLowerCase().trim();
    const list = users.filter((user) => user.userid != null && user.username);
    if (!query) return list.slice(0, 8);
    return list
      .filter(
        (user) =>
          user.username.toLowerCase().includes(query) ||
          user.displayName?.toLowerCase().includes(query),
      )
      .slice(0, 8);
  };

  return (
    <div className='space-y-4 mt-4'>
      <div className='flex items-center justify-between'>
        <h3 className='text-lg font-medium text-zinc-900 dark:text-white'>Departments</h3>
        <div className='flex items-center space-x-3'>
          <button
            onClick={newDepartment}
            className='inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md text-white bg-primary hover:bg-primary/90 transition-colors'
          >
            <IconPlus className='w-4 h-4 mr-1.5' />
            New Department
          </button>
        </div>
      </div>

      <div className='space-y-3'>
        {departments.map((department) => (
          <Disclosure
            as='div'
            key={department.id}
            className='rounded-2xl bg-white shadow-[0_1px_3px_0_rgb(0,0,0,0.06),0_1px_2px_-1px_rgb(0,0,0,0.04)] dark:bg-zinc-900/70 dark:shadow-zinc-950/30'
          >
            {({ open }) => (
              <>
                <Disclosure.Button className='w-full px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-lg'>
                  <div className='flex items-center justify-between'>
                    <div className='flex items-center space-x-2'>
                      <span className='text-sm font-medium text-zinc-900 dark:text-white'>
                        {department.name}
                      </span>
                      {department.leadUser && (
                        <span className='text-xs text-zinc-500 dark:text-zinc-400'>
                          · {department.leadUser.username}
                        </span>
                      )}
                    </div>
                    <IconChevronDown
                      className={clsx(
                        'w-5 h-5 text-zinc-500 transition-transform',
                        open ? 'transform rotate-180' : '',
                      )}
                    />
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
                  <Disclosure.Panel className='px-4 pb-4'>
                    <div className='space-y-4'>
                      <div>
                        <input
                          type='text'
                          placeholder='Department name'
                          value={department.name}
                          onChange={(e) => updateDepartment(e.target.value, department.id)}
                          className='w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50'
                        />
                      </div>

                      <div>
                        <h4 className='text-sm font-medium text-zinc-900 dark:text-white mb-2'>
                          Department Color
                        </h4>
                        <div className='flex items-center space-x-3'>
                          <input
                            type='color'
                            className='w-12 h-8 rounded border border-zinc-300 dark:border-zinc-700 cursor-pointer'
                            value={department.color || '#6b7280'}
                            onChange={(e) => updateDepartmentColor(e.target.value, department.id)}
                          />
                          <input
                            type='text'
                            className='flex-1 px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-md text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent'
                            value={department.color || '#6b7280'}
                            onChange={(e) => updateDepartmentColor(e.target.value, department.id)}
                            placeholder='#6b7280'
                          />
                        </div>
                      </div>

                      <div>
                        <h4 className='text-sm font-medium text-zinc-900 dark:text-white mb-2'>
                          Department Lead
                        </h4>
                        <Combobox
                          value={department.leadUser || null}
                          onChange={(lead: MemberOption | null) =>
                            updateDepartmentLead(lead, department.id)
                          }
                          nullable
                        >
                          <div className='relative'>
                            <Combobox.Input
                              className='w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-zinc-600 bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/50'
                              displayValue={(lead: DepartmentLead | null) => lead?.username || ''}
                              onChange={(e) =>
                                setLeadQueries((prev) => ({
                                  ...prev,
                                  [department.id]: e.target.value,
                                }))
                              }
                              placeholder='Search member…'
                            />
                            <Transition
                              as={Fragment}
                              leave='transition ease-in duration-100'
                              leaveFrom='opacity-100'
                              leaveTo='opacity-0'
                              afterLeave={() =>
                                setLeadQueries((prev) => ({ ...prev, [department.id]: '' }))
                              }
                            >
                              <Combobox.Options className='absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-xl bg-white py-1 text-sm shadow-xl dark:bg-zinc-800'>
                                <Combobox.Option
                                  value={null}
                                  className={({ active }) =>
                                    clsx(
                                      'cursor-pointer select-none px-3 py-2',
                                      active
                                        ? 'bg-primary/10 text-primary'
                                        : 'text-zinc-900 dark:text-white',
                                    )
                                  }
                                >
                                  {({ selected }) => (
                                    <span className={selected ? 'font-semibold' : ''}>None</span>
                                  )}
                                </Combobox.Option>
                                {filteredMembers(department.id).length === 0 ? (
                                  <div className='px-3 py-2 text-sm text-zinc-500'>
                                    No members found.
                                  </div>
                                ) : (
                                  filteredMembers(department.id).map((member) => (
                                    <Combobox.Option
                                      key={member.userid}
                                      value={member}
                                      className={({ active }) =>
                                        clsx(
                                          'flex cursor-pointer select-none items-center gap-2 px-3 py-2',
                                          active ? 'bg-primary/10' : '',
                                        )
                                      }
                                    >
                                      {({ selected }) => (
                                        <>
                                          <img
                                            src={`/api/user/${member.userid}/avatar`}
                                            className='h-5 w-5 rounded-full object-cover'
                                            alt={member.username}
                                          />
                                          <span
                                            className={clsx(
                                              'text-zinc-900 dark:text-white',
                                              selected ? 'font-semibold' : '',
                                            )}
                                          >
                                            {member.username}
                                          </span>
                                          {selected && (
                                            <IconCheck className='ml-auto h-4 w-4 text-primary' />
                                          )}
                                        </>
                                      )}
                                    </Combobox.Option>
                                  ))
                                )}
                              </Combobox.Options>
                            </Transition>
                          </div>
                        </Combobox>
                        {workspace.settings?.departmentLeadsEnabled && (
                          <p className='mt-1.5 text-xs text-zinc-500 dark:text-zinc-400'>
                            Members in this department will use this lead as their Orbit line
                            manager.
                          </p>
                        )}
                      </div>

                      <div className='flex gap-2'>
                        <button
                          onClick={() => saveDepartment(department.id)}
                          className='inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md text-white bg-primary hover:bg-primary/90 transition-colors'
                        >
                          Save Changes
                        </button>
                        <button
                          onClick={() => deleteDepartment(department.id)}
                          className='inline-flex items-center px-3 py-1.5 text-sm font-medium rounded-md text-white bg-red-500 hover:bg-red-600 transition-colors'
                        >
                          <IconTrash
                            size={16}
                            className='mr-1.5'
                          />
                          Delete Department
                        </button>
                      </div>
                    </div>
                  </Disclosure.Panel>
                </Transition>
              </>
            )}
          </Disclosure>
        ))}
      </div>

      {departments.length === 0 && (
        <div className='text-center py-8 text-zinc-500 dark:text-zinc-400'>
          <p>No departments created yet.</p>
          <p className='text-sm mt-1'>Click &quot;New Department&quot; to get started.</p>
        </div>
      )}
    </div>
  );
};

export default DepartmentsManager;
