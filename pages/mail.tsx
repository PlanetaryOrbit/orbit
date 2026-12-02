'use client';

import ComposeDialog from '@/components/mail/ComposeDialog';
import { EMPTY_DRAFT, type ComposeDraft } from '@/components/mail/draft';
import ListHeader from '@/components/mail/ListHeader';
import MailSidebar from '@/components/mail/MailSidebar';
import MessageList from '@/components/mail/MessageList';
import MessageView from '@/components/mail/MessageView';
import { filterMessages } from '@/components/mail/search';
import Topbar from '@/components/topbar';
import { WorkspacesEmptyState } from '@/components/workspaces/shell';
import { useMailFolder } from '@/hooks/useMailFolder';
import { useMailMessage } from '@/hooks/useMailMessage';
import { useMailShortcuts } from '@/hooks/useMailShortcuts';
import { useMailSummary } from '@/hooks/useMailSummary';
import { getApiErrorMessage } from '@/utils/apiErrorMessage';
import { mailApi } from '@/utils/mailbox/client';
import type { MailFolder, MailSummary } from '@/utils/mailbox/types';
import { IconMailOff } from '@tabler/icons-react';
import clsx from 'clsx';
import type { NextPage } from 'next';
import Head from 'next/head';
import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';

const CARD_CLASS =
  'min-h-0 flex-col overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-zinc-900/70';

const Mail: NextPage = () => {
  const summary = useMailSummary();
  const [folder, setFolder] = useState<MailFolder>('inbox');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ComposeDraft | null>(null);
  const [query, setQuery] = useState('');
  const [replyFocusToken, setReplyFocusToken] = useState(0);

  const list = useMailFolder(folder, summary.enabled);
  const { message, loading: messageLoading } = useMailMessage(selectedId);

  const visibleMessages = useMemo(
    () => filterMessages(list.messages, query),
    [list.messages, query],
  );

  const run = async (action: () => Promise<void>, failure: string) => {
    try {
      await action();
    } catch (error) {
      toast.error(getApiErrorMessage(error, failure));
    }
  };

  const changeFolder = (next: MailFolder) => {
    setFolder(next);
    setSelectedId(null);
    setQuery('');
  };

  const openMessage = (item: MailSummary) => {
    setSelectedId(item.id);
    if (item.read) return;

    list.patchMessage(item.id, { read: true });
    void run(async () => {
      await mailApi.setRead(item.id, true);
      await summary.refresh();
    }, 'Failed to mark as read');
  };

  const toggleRead = (item: MailSummary) => {
    const read = !item.read;

    list.patchMessage(item.id, { read });
    void run(async () => {
      try {
        await mailApi.setRead(item.id, read);
        await summary.refresh();
      } catch (error) {
        list.patchMessage(item.id, { read: item.read });
        throw error;
      }
    }, 'Failed to update the message');
  };

  const markSelectedUnread = () => {
    const item = list.messages.find(({ id }) => id === selectedId);
    if (!item) return;

    setSelectedId(null);
    toggleRead({ ...item, read: true });
  };

  const deleteMessage = (item: MailSummary) => {
    void run(async () => {
      await mailApi.remove(item.id);
      list.removeMessage(item.id);
      if (selectedId === item.id) setSelectedId(null);
      await summary.refresh();
      toast.success('Message deleted');
    }, 'Failed to delete the message');
  };

  const stepSelection = (offset: number) => {
    const index = visibleMessages.findIndex(({ id }) => id === selectedId);
    const target = visibleMessages[index === -1 ? 0 : index + offset];
    if (target) openMessage(target);
  };

  const selectedItem = list.messages.find(({ id }) => id === selectedId);

  useMailShortcuts(
    {
      onNext: () => stepSelection(1),
      onPrevious: () => stepSelection(-1),
      onCompose: () => setDraft(EMPTY_DRAFT),
      onReply: () => message && setReplyFocusToken((token) => token + 1),
      onDelete: () => selectedItem && deleteMessage(selectedItem),
      onClose: () => setSelectedId(null),
    },
    summary.enabled && draft === null,
  );

  const handleSent = () => {
    setDraft(null);
    if (folder === 'sent') list.reload();
  };

  const unavailable = summary.loaded && !summary.enabled;

  return (
    <>
      <Head>
        <title>Mail · Orbit</title>
      </Head>

      <div className='min-h-screen bg-zinc-50 dark:bg-zinc-950'>
        <Topbar />

        {unavailable ? (
          <div className='px-4 py-16'>
            <WorkspacesEmptyState
              icon={IconMailOff}
              title={
                summary.suspended
                  ? 'Your mailbox is suspended'
                  : 'Mail is not available for your account'
              }
              description={
                summary.suspended
                  ? 'An instance owner has suspended this mailbox. You cannot send or receive mail until it is restored.'
                  : 'Mailboxes are either turned off for this instance, or your role does not include the “Use mailbox” permission. Ask a workspace admin for access.'
              }
            />
          </div>
        ) : (
          <main className='mx-auto flex h-[calc(100dvh-4rem)] min-h-[32rem] max-w-7xl gap-4 px-4 py-4 sm:px-6 lg:px-8'>
            {summary.address && (
              <MailSidebar
                folder={folder}
                unread={summary.unread}
                address={summary.address}
                onFolderChange={changeFolder}
                onCompose={() => setDraft(EMPTY_DRAFT)}
              />
            )}

            <section
              className={clsx(
                CARD_CLASS,
                'w-full lg:flex lg:w-[24rem] lg:shrink-0',
                selectedId ? 'hidden' : 'flex',
              )}
            >
              <ListHeader
                folder={folder}
                unread={summary.unread}
                query={query}
                refreshing={list.loading}
                onFolderChange={changeFolder}
                onQueryChange={setQuery}
                onRefresh={list.reload}
                onCompose={() => setDraft(EMPTY_DRAFT)}
              />
              <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
                <MessageList
                  messages={visibleMessages}
                  selectedId={selectedId}
                  loading={!summary.loaded || list.loading}
                  loadingMore={list.loadingMore}
                  hasMore={list.hasMore && query.trim() === ''}
                  sent={folder === 'sent'}
                  searching={query.trim() !== ''}
                  onSelect={openMessage}
                  onToggleRead={toggleRead}
                  onDelete={deleteMessage}
                  onLoadMore={() => void list.loadMore()}
                />
              </div>
            </section>

            <section
              className={clsx(CARD_CLASS, 'min-w-0 flex-1 lg:flex', selectedId ? 'flex' : 'hidden')}
            >
              <MessageView
                message={message}
                loading={messageLoading}
                hasSelection={selectedId !== null}
                ownAddress={summary.address ?? ''}
                replyFocusToken={replyFocusToken}
                onBack={() => setSelectedId(null)}
                onReply={() => setReplyFocusToken((token) => token + 1)}
                onToggleRead={markSelectedUnread}
                onDelete={() => selectedItem && deleteMessage(selectedItem)}
                onExpandReply={setDraft}
                onReplySent={() => folder === 'sent' && list.reload()}
              />
            </section>
          </main>
        )}
      </div>

      <ComposeDialog
        draft={draft}
        from={summary.address ?? ''}
        onClose={() => setDraft(null)}
        onSent={handleSent}
      />
    </>
  );
};

export default Mail;
