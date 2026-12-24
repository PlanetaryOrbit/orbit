import SwitchComponenet from '@/components/switch';
import { workspacestate } from '@/state';
import { FC } from '@/types/settingsComponent';
import { IconClipboardList } from '@tabler/icons-react';
import axios from 'axios';
import React from 'react';
import type toast from 'react-hot-toast';
import { useRecoilState } from 'recoil';

type props = {
  triggerToast: typeof toast;
};

const ApplicationsToggle: FC<props> = ({ triggerToast }) => {
  const [workspace, setWorkspace] = useRecoilState(workspacestate);

  const update = async () => {
    const res = await axios.patch(
      `/api/workspace/${workspace.groupId}/settings/general/applications`,
      {
        enabled: !workspace.settings.applicationsEnabled,
      },
    );
    if (res.status === 200) {
      const obj = JSON.parse(JSON.stringify(workspace), (key, value) =>
        typeof value === 'bigint' ? value.toString() : value,
      );
      obj.settings.applicationsEnabled = !workspace.settings.applicationsEnabled;
      setWorkspace(obj);
      triggerToast.success('Updated applications!');
    } else {
      triggerToast.error('Failed to update applications.');
    }
  };

  return (
    <div className='flex items-center justify-between px-5 py-4'>
      <div className='flex items-center gap-3'>
        <div className='p-2 bg-primary/10 rounded-lg'>
          <IconClipboardList
            size={18}
            className='text-primary'
          />
        </div>
        <div>
          <p className='text-sm font-medium text-zinc-900 dark:text-white'>Applications</p>
          <p className='text-xs text-zinc-500 dark:text-zinc-400'>
            Allow members to apply for positions and let staff review them
          </p>
        </div>
      </div>
      <SwitchComponenet
        checked={workspace.settings?.applicationsEnabled}
        onChange={update}
        label=''
        classoverride='mt-0'
      />
    </div>
  );
};

ApplicationsToggle.title = 'Applications';

export default ApplicationsToggle;
