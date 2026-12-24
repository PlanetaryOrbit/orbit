import AuthShell from '@/components/auth/AuthShell';
import { RESET_STEP_COUNT } from '@/components/auth/reset/types';
import type { ResetSession, ResetStep } from '@/components/auth/reset/types';
import ResetPasswordFlow from '@/components/auth/ResetPasswordFlow';
import { useLoginAppearance } from '@/hooks/useLoginAppearance';
import type { NextPage } from 'next';
import Head from 'next/head';
import Router from 'next/router';
import { useState } from 'react';

const ForgotPassword: NextPage = () => {
  const appearance = useLoginAppearance();
  const [step, setStep] = useState<ResetStep>(0);
  const [username, setUsername] = useState('');
  const [session, setSession] = useState<ResetSession | null>(null);
  const [emailCode, setEmailCode] = useState('');

  if (!appearance.loaded) return null;

  return (
    <>
      <Head>
        <title>Reset password · Orbit</title>
      </Head>

      <AuthShell
        accentRgb={appearance.accentRgb}
        headline='Reset your password.'
        description="We'll verify it's you, then let you set a new password."
        background={appearance.background}
        progress={{ current: step, total: RESET_STEP_COUNT }}
        contentKey={step}
      >
        <ResetPasswordFlow
          step={step}
          username={username}
          session={session}
          emailCode={emailCode}
          onStart={(nextUsername, nextSession) => {
            setUsername(nextUsername);
            setSession(nextSession);
            setEmailCode('');
            setStep(1);
          }}
          onStepChange={setStep}
          onEmailVerified={(code) => {
            setEmailCode(code);
            setStep(3);
          }}
          onComplete={() => Router.push('/')}
        />
      </AuthShell>
    </>
  );
};

export default ForgotPassword;
