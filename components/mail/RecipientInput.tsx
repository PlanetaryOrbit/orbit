import { isValidAddress } from '@/utils/mailbox/address';
import { IconX } from '@tabler/icons-react';
import clsx from 'clsx';
import { useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';

import { splitAddresses } from './format';

type RecipientInputProps = {
  id: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
};

const SEPARATOR_PATTERN = /[\s,;]/;

export default function RecipientInput({ id, values, onChange, placeholder }: RecipientInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');

  const commit = (raw: string) => {
    const additions = splitAddresses(raw);
    setText('');
    if (additions.length > 0) onChange(Array.from(new Set([...values, ...additions])));
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    if (SEPARATOR_PATTERN.test(value)) commit(value);
    else setText(value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && text.trim()) {
      event.preventDefault();
      commit(text);
    } else if (event.key === 'Backspace' && !text && values.length > 0) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className='flex min-h-[2.25rem] w-full cursor-text flex-wrap items-center gap-1.5 py-1.5'
    >
      {values.map((value) => (
        <span
          key={value}
          className={clsx(
            'inline-flex items-center gap-1 rounded-lg py-0.5 pr-1 pl-2 text-xs font-medium',
            isValidAddress(value)
              ? 'bg-zinc-100 text-zinc-700 dark:bg-white/10 dark:text-zinc-200'
              : 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
          )}
        >
          {value}
          <button
            type='button'
            onClick={() => onChange(values.filter((entry) => entry !== value))}
            aria-label={`Remove ${value}`}
            className='flex h-4 w-4 items-center justify-center rounded text-current opacity-60 transition-opacity hover:opacity-100'
          >
            <IconX
              className='h-3 w-3'
              stroke={2}
            />
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        id={id}
        type='text'
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onBlur={() => commit(text)}
        placeholder={values.length === 0 ? placeholder : undefined}
        autoComplete='off'
        className='min-w-[8rem] flex-1 bg-transparent text-sm text-zinc-900 border-0 outline-none focus:border-0 focus:ring-0 placeholder:text-zinc-400 dark:text-white dark:placeholder:text-zinc-500'
      />
    </div>
  );
}
