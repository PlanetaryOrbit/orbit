import { getApiErrorMessage } from '@/utils/apiErrorMessage';
import { mailApi } from '@/utils/mailbox/client';
import type { MailDetail } from '@/utils/mailbox/types';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';

export function useMailMessage(id: string | null) {
  const [message, setMessage] = useState<MailDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMessage(null);
    if (!id) return;

    let active = true;
    setLoading(true);

    mailApi
      .get(id)
      .then((detail) => active && setMessage(detail))
      .catch((error) => active && toast.error(getApiErrorMessage(error, 'Failed to open message')))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [id]);

  return { message, loading };
}
