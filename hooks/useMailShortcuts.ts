import { useEffect, useRef } from 'react';

type MailShortcuts = {
  onNext: () => void;
  onPrevious: () => void;
  onCompose: () => void;
  onReply: () => void;
  onDelete: () => void;
  onClose: () => void;
};

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement && (TYPING_TAGS.has(target.tagName) || target.isContentEditable)
  );
}

export function useMailShortcuts(shortcuts: MailShortcuts, active: boolean) {
  const handlers = useRef(shortcuts);

  useEffect(() => {
    handlers.current = shortcuts;
  });

  useEffect(() => {
    if (!active) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;

      const actions: Record<string, () => void> = {
        j: handlers.current.onNext,
        ArrowDown: handlers.current.onNext,
        k: handlers.current.onPrevious,
        ArrowUp: handlers.current.onPrevious,
        c: handlers.current.onCompose,
        r: handlers.current.onReply,
        Delete: handlers.current.onDelete,
        '#': handlers.current.onDelete,
        Escape: handlers.current.onClose,
      };

      const action = actions[event.key];
      if (!action) return;

      event.preventDefault();
      action();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);
}
