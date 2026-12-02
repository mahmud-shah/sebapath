'use client';

import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';

import { createTestPlanStore } from './services/test-plan-store';
import { TestPlanContext } from './test-plan-context';

type TestPlanProviderProps = Readonly<{
  children: ReactNode;
}>;

export function TestPlanProvider({ children }: TestPlanProviderProps) {
  const [store] = useState(createTestPlanStore);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const value = useMemo(() => ({ state, dispatch: store.dispatch }), [state, store]);

  return <TestPlanContext.Provider value={value}>{children}</TestPlanContext.Provider>;
}
