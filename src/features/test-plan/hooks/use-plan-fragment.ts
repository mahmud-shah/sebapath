'use client';

import { useSyncExternalStore } from 'react';

const fragmentChangedEvent = 'sebapath:plan-fragment-changed';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  window.addEventListener(fragmentChangedEvent, onChange);

  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(fragmentChangedEvent, onChange);
  };
}

function getSnapshot() {
  return window.location.hash;
}

function getServerSnapshot() {
  return '';
}

export function usePlanFragment() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function clearPlanFragment(expectedFragment: string): boolean {
  if (expectedFragment.length === 0 || window.location.hash !== expectedFragment) {
    return false;
  }

  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${window.location.search}`,
  );

  window.dispatchEvent(new Event(fragmentChangedEvent));

  return true;
}
