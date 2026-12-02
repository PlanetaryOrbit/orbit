import { mailApi } from '@/utils/mailbox/client';
import type { MailSummaryState } from '@/utils/mailbox/types';
import { useCallback, useEffect, useState } from 'react';

const INITIAL_STATE: MailSummaryState = {
  enabled: false,
  suspended: false,
  address: null,
  unread: 0,
};

export function useMailSummary() {
  const [summary, setSummary] = useState(INITIAL_STATE);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setSummary(await mailApi.summary());
    } catch (error) {
      console.error('[MAIL] Failed to load mailbox summary:', error);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...summary, loaded, refresh };
}
