import { getApiErrorMessage } from '@/utils/apiErrorMessage';
import { mailApi } from '@/utils/mailbox/client';
import type { MailFolder, MailSummary } from '@/utils/mailbox/types';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';

export function useMailFolder(folder: MailFolder, enabled: boolean) {
  const [messages, setMessages] = useState<MailSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    setLoading(true);
    setMessages([]);
    setNextCursor(null);

    mailApi
      .list(folder)
      .then((page) => {
        if (!active) return;
        setMessages(page.messages);
        setNextCursor(page.nextCursor);
      })
      .catch((error) => active && toast.error(getApiErrorMessage(error, 'Failed to load mail')))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [folder, enabled, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadingMore) return;

    setLoadingMore(true);
    try {
      const page = await mailApi.list(folder, nextCursor);
      setMessages((current) => [...current, ...page.messages]);
      setNextCursor(page.nextCursor);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to load more mail'));
    } finally {
      setLoadingMore(false);
    }
  }, [folder, nextCursor, loadingMore]);

  const patchMessage = useCallback((id: string, patch: Partial<MailSummary>) => {
    setMessages((current) =>
      current.map((message) => (message.id === id ? { ...message, ...patch } : message)),
    );
  }, []);

  const removeMessage = useCallback((id: string) => {
    setMessages((current) => current.filter((message) => message.id !== id));
  }, []);

  return {
    messages,
    loading,
    loadingMore,
    hasMore: nextCursor !== null,
    reload,
    loadMore,
    patchMessage,
    removeMessage,
  };
}
