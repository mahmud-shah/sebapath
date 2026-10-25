'use client';

import { useCallback, useEffect, useState } from 'react';

import { loadStaffMfaState } from '../services/load-staff-mfa-state';
import { subscribeStaffAuth } from '../services/subscribe-staff-auth';
import type { StaffAuthState } from '../types/staff-auth-state';
import type { StaffMfaState } from '../types/staff-mfa-state';

export function useStaffAuthState() {
  const [state, setState] = useState<StaffAuthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    let active = true;
    let revision = 0;
    let knownUserId: string | null | undefined;
    let displayed: StaffAuthState = { status: 'loading' };
    let unsubscribe: (() => void) | undefined;

    function publish(next: StaffAuthState) {
      if (!active) {
        return;
      }

      displayed = next;
      setState(next);
    }

    async function load(expectedUserId: string | undefined, preserveEnrollment: boolean) {
      const requestRevision = ++revision;

      if (!preserveEnrollment) {
        publish({ status: 'loading' });
      }

      let next: StaffMfaState;

      try {
        next = await loadStaffMfaState();
      } catch {
        next = { status: 'unavailable' };
      }

      if (!active || requestRevision !== revision) {
        return;
      }

      if (expectedUserId !== undefined && 'userId' in next && next.userId !== expectedUserId) {
        publish({ status: 'unavailable' });
        return;
      }

      if ('userId' in next) {
        knownUserId = next.userId;
      } else if (next.status === 'signed-out') {
        knownUserId = null;
      }

      // Enrollment creates an unfinished factor before its code is verified.
      if (
        preserveEnrollment &&
        displayed.status === 'enrollment-required' &&
        next.status === 'unfinished-enrollment' &&
        displayed.userId === next.userId
      ) {
        return;
      }

      publish(next);
    }

    let timer = setTimeout(() => {
      void load(undefined, false);
    }, 0);

    try {
      unsubscribe = subscribeStaffAuth((change) => {
        if (!active) {
          return;
        }

        clearTimeout(timer);

        if (change.event === 'SIGNED_OUT' || change.userId === null) {
          revision += 1;
          knownUserId = null;
          publish({ status: 'signed-out' });
          return;
        }

        const sameUser =
          knownUserId === change.userId &&
          'userId' in displayed &&
          displayed.userId === change.userId;

        const routineEvent =
          change.event === 'SIGNED_IN' ||
          change.event === 'TOKEN_REFRESHED' ||
          change.event === 'INITIAL_SESSION';

        knownUserId = change.userId;

        void load(change.userId, sameUser && routineEvent);
      });
    } catch {
      clearTimeout(timer);
      revision += 1;

      timer = setTimeout(() => {
        publish({ status: 'unavailable' });
      }, 0);
    }

    return () => {
      active = false;
      revision += 1;
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, [attempt]);

  return { state, reload };
}
