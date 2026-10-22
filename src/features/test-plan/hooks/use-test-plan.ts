'use client';

import { useContext } from 'react';

import { TestPlanContext } from '../test-plan-context';

export function useTestPlan() {
  const context = useContext(TestPlanContext);

  if (context === null) {
    throw new Error('useTestPlan must be used within TestPlanProvider');
  }

  return context;
}
