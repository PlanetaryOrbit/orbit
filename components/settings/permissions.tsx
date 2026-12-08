import Bans, { type WorkspaceBan } from '@/components/settings/permissions/bans';
import Departments, { type Department } from '@/components/settings/permissions/departments';
import Roles from '@/components/settings/permissions/roles';
import Users from '@/components/settings/permissions/users';
import { role } from '@/utils/database';
import { Role } from 'noblox.js';
import React, { FC } from 'react';

type Props = {
  users: any[];
  roles: role[];
  departments: Department[];
  grouproles: Role[];
  bans: WorkspaceBan[];
};

const Permissions: FC<Props> = (props) => {
  const [roles, setRoles] = React.useState<role[]>(props.roles);
  const [departments, setDepartments] = React.useState<Department[]>(props.departments);

  return (
    <div className='space-y-5'>
      <Users
        roles={roles}
        users={props.users}
      />
      <Roles
        setRoles={setRoles}
        roles={roles}
        grouproles={props.grouproles}
      />
      <Departments
        setDepartments={setDepartments}
        departments={departments}
        users={props.users}
      />
      <Bans initialBans={props.bans} />
    </div>
  );
};

export default Permissions;
