import SwitchComponenet from '@/components/switch';
import { workspacestate } from '@/state';
import { FC } from '@/types/settingsComponent';
import { IconUserStar } from '@tabler/icons-react';
import axios from 'axios';
import React from 'react';
import type toast from 'react-hot-toast';
import { useRecoilState } from 'recoil';

type props = {
  triggerToast: typeof toast;
};

const DepartmentLeads: FC<props> = (props) => {
  const triggerToast = props.triggerToast;
  const [workspace, setWorkspace] = useRecoilState(workspacestate);

  const updateSetting = async () => {
    const next = !workspace.settings.departmentLeadsEnabled;
    const res = await axios.patch(
      `/api/workspace/${workspace.groupId}/settings/general/department-leads`,
      { enabled: next },
    );
    if (res.status === 200) {
      const obj = JSON.parse(JSON.stringify(workspace), (key, value) =>
        typeof value === 'bigint' ? value.toString() : value,
      );
      obj.settings.departmentLeadsEnabled = next;
      setWorkspace(obj);
      triggerToast.success(
        next
          ? 'Department lead manager sync enabled'
          : 'Department lead manager sync disabled',
      );
    } else {
      triggerToast.error('Failed to update department lead sync.');
    }
  };

  return (
    <div className='flex items-center justify-between px-5 py-4'>
      <div className='flex items-center gap-3'>
        <div className='p-2 bg-primary/10 rounded-lg'>
          <IconUserStar
            size={18}
            className='text-primary'
          />
        </div>
        <div>
          <p className='text-sm font-medium text-zinc-900 dark:text-white'>Department leads</p>
          <p className='text-xs text-zinc-500 dark:text-zinc-400'>
            Use each department&apos;s lead as the Orbit line manager for members in that department
          </p>
        </div>
      </div>
      <SwitchComponenet
        checked={workspace.settings?.departmentLeadsEnabled}
        onChange={updateSetting}
        label=''
        classoverride='mt-0'
      />
    </div>
  );
};

DepartmentLeads.title = 'Department leads';

export default DepartmentLeads;
