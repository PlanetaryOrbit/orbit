import type { MailFolder } from '@/utils/mailbox/types';
import { IconInbox, IconSend } from '@tabler/icons-react';
import type { ElementType } from 'react';

export const MAIL_FOLDERS: { id: MailFolder; label: string; icon: ElementType }[] = [
  { id: 'inbox', label: 'Inbox', icon: IconInbox },
  { id: 'sent', label: 'Sent', icon: IconSend },
];
