'use client';

import { useEffect, useRef, useState } from 'react';

import { getStaffPageMessages } from '@/shared/i18n/get-staff-page-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';
import { Card } from '@/shared/ui/Card';
import { PageShell } from '@/shared/ui/PageShell';
import { PreferencesControls } from '@/shared/ui/PreferencesControls';

import { useStaffAuthState } from '../hooks/use-staff-auth-state';
import { signOutStaff } from '../services/sign-out-staff';
import type { StaffAuthState } from '../types/staff-auth-state';
import type { StaffSignOutResult } from '../types/staff-sign-out-result';
import styles from './StaffAuthPage.module.css';
import { StaffMfaChallenge } from './StaffMfaChallenge';
import { StaffMfaEnrollment } from './StaffMfaEnrollment';
import { StaffSignInForm } from './StaffSignInForm';

export function StaffAuthPage() {
  const { messages } = usePreferences();
  const { state, reload } = useStaffAuthState();
  const identity = 'userId' in state ? state.userId : state.status;

  return (
    <PageShell
      brand={messages.setup.brand}
      navigation={messages.navigation}
      controls={<PreferencesControls />}
      width="reading"
    >
      <StaffAuthPanel key={identity} state={state} onReload={reload} />
    </PageShell>
  );
}

type StaffAuthPanelProps = Readonly<{
  state: StaffAuthState;
  onReload: () => void;
}>;

function StaffAuthPanel({ state, onReload }: StaffAuthPanelProps) {
  const { locale } = usePreferences();
  const messages = getStaffPageMessages(locale);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const mounted = useRef(false);
  const inFlight = useRef(false);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  async function handleSignOut() {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    setSignOutFailed(false);
    setSigningOut(true);

    let result: StaffSignOutResult;

    try {
      result = await signOutStaff();
    } catch {
      result = { status: 'error', kind: 'unavailable' };
    }

    if (!mounted.current) {
      return;
    }

    if (result.status === 'signed-out') {
      onReload();
      return;
    }

    inFlight.current = false;
    setSigningOut(false);
    setSignOutFailed(true);
  }

  if (signingOut) {
    return (
      <StaffFeedback
        title={messages.signingOutTitle}
        description={messages.signingOutDescription}
        pending
      />
    );
  }

  const canSignOut = state.status !== 'signed-out' && state.status !== 'loading';

  return (
    <div className={styles.stack}>
      {signOutFailed ? (
        <StaffFeedback
          title={messages.signOutErrorTitle}
          description={messages.signOutErrorDescription}
          onRetry={onReload}
        />
      ) : (
        <StaffAuthContent state={state} onReload={onReload} />
      )}

      {canSignOut ? (
        <div className={styles.actions}>
          <Button variant="secondary" onClick={handleSignOut}>
            {messages.signOut}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function StaffAuthContent({ state, onReload }: StaffAuthPanelProps) {
  const { locale } = usePreferences();
  const messages = getStaffPageMessages(locale);

  switch (state.status) {
    case 'loading':
      return (
        <StaffFeedback
          title={messages.loadingTitle}
          description={messages.loadingDescription}
          pending
        />
      );

    case 'signed-out':
      return <StaffSignInForm onSignedIn={onReload} />;

    case 'enrollment-required':
      return (
        <StaffMfaEnrollment userId={state.userId} onVerified={onReload} onCheckState={onReload} />
      );

    case 'unfinished-enrollment':
    case 'verification-required':
      return (
        <StaffMfaChallenge
          userId={state.userId}
          factors={state.factors}
          unfinished={state.status === 'unfinished-enrollment'}
          onVerified={onReload}
          onCheckState={onReload}
        />
      );

    case 'mfa-verified':
      return (
        <StaffFeedback
          title={messages.verifiedTitle}
          description={messages.verifiedDescription}
          onRetry={onReload}
        />
      );

    case 'unsupported-factor':
      return (
        <StaffFeedback
          title={messages.unsupportedTitle}
          description={messages.unsupportedDescription}
          onRetry={onReload}
        />
      );

    case 'unavailable':
      return (
        <StaffFeedback
          title={messages.unavailableTitle}
          description={messages.unavailableDescription}
          onRetry={onReload}
        />
      );
  }
}

type StaffFeedbackProps = Readonly<{
  title: string;
  description: string;
  pending?: boolean;
  onRetry?: () => void;
}>;

function StaffFeedback({ title, description, pending = false, onRetry }: StaffFeedbackProps) {
  const { locale } = usePreferences();
  const messages = getStaffPageMessages(locale);

  return (
    <Card className={styles.feedback}>
      <h1 className={styles.heading}>{title}</h1>

      <p className={styles.description} role={pending ? 'status' : undefined}>
        {description}
      </p>

      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          {messages.retry}
        </Button>
      ) : null}
    </Card>
  );
}
