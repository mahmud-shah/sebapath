'use client';

import { useCallback, useEffect, useRef } from 'react';

export function useRevealRecord(recordId: string | null, ready: boolean) {
  const pending = useRef(recordId);
  const targets = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    if (!ready || pending.current === null) {
      return;
    }

    const target = targets.current.get(pending.current);
    pending.current = null;

    if (target) {
      (target.closest('li') ?? target).scrollIntoView({ block: 'center' });
      target.focus({ preventScroll: true });
    }
  }, [ready]);

  return useCallback(
    (id: string) => (node: HTMLElement | null) => {
      if (node) {
        targets.current.set(id, node);
      } else {
        targets.current.delete(id);
      }
    },
    [],
  );
}
