'use client';

import { useMemo, useReducer, type ReactNode } from 'react';

import { TestPlanContext } from './test-plan-context';
import { initialTestPlanState, testPlanReducer } from './utils/test-plan-reducer';

type TestPlanProviderProps = Readonly<{
  children: ReactNode;
}>;

export function TestPlanProvider({ children }: TestPlanProviderProps) {
  const [state, dispatch] = useReducer(testPlanReducer, initialTestPlanState);
  const value = useMemo(() => ({ state, dispatch }), [state]);

  return <TestPlanContext.Provider value={value}>{children}</TestPlanContext.Provider>;
}
