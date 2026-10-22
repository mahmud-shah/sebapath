'use client';

import { createContext, type Dispatch } from 'react';

import type { TestPlanAction } from './types/test-plan-action';
import type { TestPlanState } from './types/test-plan-state';

export const TestPlanContext = createContext<{
  state: TestPlanState;
  dispatch: Dispatch<TestPlanAction>;
} | null>(null);
