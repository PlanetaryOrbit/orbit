import { useState } from 'react';
import { useForm } from 'react-hook-form';

import AuthButton from '../AuthButton';
import AuthHeading from '../AuthHeading';
import Field from '../Field';

type EmailCodeStepProps = {
  maskedEmail: string;
  onBack: () => void;
  onVerify: (code: string) => Promise<string | null>;
};

export default function EmailCodeStep({ maskedEmail, onBack, onVerify }: EmailCodeStepProps) {
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ code: string }>();

  const submit = handleSubmit(async (values) => {
    setError(null);
    setError(await onVerify(values.code.trim()));
  });

  return (
    <form
      onSubmit={submit}
      noValidate
    >
      <AuthHeading
        title='Check your email'
        subtitle={`We sent a 6-digit code to ${maskedEmail}. Enter it below to continue.`}
      />

      <Field
        label='Verification code'
        inputMode='numeric'
        autoComplete='one-time-code'
        maxLength={6}
        error={errors.code?.message}
        {...register('code', {
          required: 'Enter the 6-digit code',
          pattern: { value: /^\d{6}$/, message: 'Enter the 6-digit code' },
        })}
      />

      {error && <p className='mt-4 text-center text-sm text-red-500'>{error}</p>}

      <div className='mt-8 space-y-1'>
        <AuthButton
          type='submit'
          className='w-full'
          loading={isSubmitting}
        >
          Verify
        </AuthButton>
        <AuthButton
          type='button'
          variant='ghost'
          className='w-full'
          disabled={isSubmitting}
          onClick={onBack}
        >
          Back
        </AuthButton>
      </div>
    </form>
  );
}
