'use client';

import { useCallback, useEffect, useState } from 'react';

import type { PublicResourceState } from '@/shared/types/public-resource-state';

export function usePublicResource<T>(
  resourceKey: string,
  load: (signal: AbortSignal) => Promise<T>,
): {
  state: PublicResourceState<T>;
  reload: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [record, setRecord] = useState<{
    key: string;
    state: PublicResourceState<T>;
  }>(() => ({
    key: resourceKey,
    state: { status: 'loading' },
  }));

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void Promise.resolve()
      .then(() => load(controller.signal))
      .then((data) => {
        if (active && !controller.signal.aborted) {
          setRecord({
            key: resourceKey,
            state: { status: 'success', data },
          });
        }
      })
      .catch((error: unknown) => {
        if (active && !controller.signal.aborted) {
          setRecord({
            key: resourceKey,
            state: { status: 'error', error },
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [resourceKey, load, attempt]);

  const reload = useCallback(() => {
    setRecord({
      key: resourceKey,
      state: { status: 'loading' },
    });

    setAttempt((value) => value + 1);
  }, [resourceKey]);

  const state: PublicResourceState<T> =
    record.key === resourceKey ? record.state : { status: 'loading' };

  return { state, reload };
}
