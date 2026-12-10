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

const Mail: NextPage = () => {
  const summary = useMailSummary();
  const [folder, setFolder] = useState<MailFolder>('inbox');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ComposeDraft | null>(null);
  const [query, setQuery] = useState('');
  const [replyFocusToken, setReplyFocusToken] = useState(0);

  const live = summary.enabled;
  const list = useMailFolder(folder, live);
  const { message, loading: messageLoading } = useMailMessage(live ? selectedId : null);

  const visibleMessages = useMemo(
    () => filterMessages(list.messages, query),
    [list.messages, query],
  );
  const address = summary.address ?? '';
  const unread = summary.unread;
  const listLoading = !summary.loaded || list.loading;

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
    live && draft === null,
  );

  const handleSent = () => {
    setDraft(null);
    if (folder === 'sent') list.reload();
  };

  const suspended = summary.loaded && summary.suspended;

  return (
    <>
      <Head>
        <title>Mail · Orbit</title>
      </Head>

      <div className='relative min-h-screen overflow-hidden bg-[#f4f4f5] dark:bg-[#09090b]'>
        <div
          aria-hidden
          className='pointer-events-none absolute -left-32 top-0 h-[28rem] w-[28rem] rounded-full bg-primary/15 blur-[100px] dark:bg-primary/20'
        />
        <div
          aria-hidden
          className='pointer-events-none absolute right-[-8rem] top-24 h-[22rem] w-[22rem] rounded-full bg-primary/10 blur-[110px] dark:bg-white/[0.03]'
        />
        <Topbar />

        {suspended ? (
          <div className='relative px-4 py-16'>
            <WorkspacesEmptyState
              icon={IconMailOff}
              title='Your mailbox is suspended'
              description='An instance owner has suspended this mailbox. You cannot send or receive mail until it is restored.'
            />
          </div>
        ) : !summary.loaded ? (
          <main className='relative mx-auto flex h-[calc(100dvh-4rem)] max-w-[92rem] items-center justify-center px-4 py-4'>
            <div className='h-9 w-9 animate-pulse rounded-full bg-primary/25' />
          </main>
        ) : live ? (
          <main className='relative mx-auto flex h-[calc(100dvh-4rem)] min-h-[36rem] max-w-[92rem] flex-col px-3 pb-3 pt-2 sm:px-5 sm:pb-5 lg:px-8'>
            <div className='flex min-h-0 flex-1 overflow-hidden rounded-[1.75rem] bg-white/70 shadow-[0_24px_80px_-48px_rgba(15,23,42,0.45)] backdrop-blur-xl dark:bg-zinc-900/40 dark:shadow-[0_30px_90px_-50px_rgba(0,0,0,0.9)]'>
              <MailSidebar
                folder={folder}
                unread={unread}
                address={address}
                onFolderChange={changeFolder}
                onCompose={() => setDraft(EMPTY_DRAFT)}
              />

              <section
                className={clsx(
                  'flex min-h-0 w-full flex-col bg-zinc-50/70 lg:w-[23rem] lg:shrink-0 dark:bg-white/[0.025]',
                  selectedId ? 'hidden lg:flex' : 'flex',
                )}
              >
                <ListHeader
                  folder={folder}
                  unread={unread}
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
                    loading={listLoading}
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
                className={clsx(
                  'min-w-0 flex-1 bg-white/55 dark:bg-transparent',
                  selectedId ? 'flex' : 'hidden lg:flex',
                )}
              >
                <MessageView
                  message={message}
                  loading={messageLoading}
                  hasSelection={selectedId !== null}
                  ownAddress={address}
                  replyFocusToken={replyFocusToken}
                  onBack={() => setSelectedId(null)}
                  onReply={() => setReplyFocusToken((token) => token + 1)}
                  onToggleRead={markSelectedUnread}
                  onDelete={() => selectedItem && deleteMessage(selectedItem)}
                  onExpandReply={setDraft}
                  onReplySent={() => folder === 'sent' && list.reload()}
                />
              </section>
            </div>
          </main>
        ) : (
          <div className='relative px-4 py-16'>
            <WorkspacesEmptyState
              icon={IconMailOff}
              title='Mail is not available for your account'
              description='Mailboxes are either turned off for this instance, or your role does not include the “Use mailbox” permission. Ask a workspace admin for access.'
            />
          </div>
        )}
      </div>

      <ComposeDialog
        draft={draft}
        from={address}
        onClose={() => setDraft(null)}
        onSent={handleSent}
      />
    </>
  );
};

export default Mail;
