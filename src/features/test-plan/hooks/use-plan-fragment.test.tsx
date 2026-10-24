// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { clearPlanFragment, usePlanFragment } from './use-plan-fragment';

function FragmentReader() {
  const fragment = usePlanFragment();

  return <output aria-label="Current fragment">{fragment}</output>;
}

function readFragment() {
  return screen.getByLabelText('Current fragment').textContent;
}

describe('usePlanFragment', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/plan');
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('reads the fragment already present when the page opens', () => {
    window.history.replaceState(null, '', '/plan#plan=initial');

    render(<FragmentReader />);

    expect(readFragment()).toBe('#plan=initial');
  });

  it('updates when a different fragment is opened', () => {
    render(<FragmentReader />);

    expect(readFragment()).toBe('');

    act(() => {
      window.history.replaceState(null, '', '/plan#plan=next');
      window.dispatchEvent(new Event('hashchange'));
    });

    expect(readFragment()).toBe('#plan=next');
  });

  it('updates when browser history navigation changes the fragment', () => {
    window.history.replaceState(null, '', '/plan#plan=first');

    render(<FragmentReader />);

    act(() => {
      window.history.replaceState(null, '', '/plan#plan=previous');
      window.dispatchEvent(new Event('popstate'));
    });

    expect(readFragment()).toBe('#plan=previous');
  });

  it('clears the matching fragment and preserves the path, query and history state', () => {
    const historyState = { marker: 'existing-navigation-state' };

    window.history.replaceState(historyState, '', '/plan?source=shared#plan=current');

    render(<FragmentReader />);

    act(() => {
      expect(clearPlanFragment('#plan=current')).toBe(true);
    });

    expect(readFragment()).toBe('');
    expect(window.location.pathname).toBe('/plan');
    expect(window.location.search).toBe('?source=shared');
    expect(window.location.hash).toBe('');
    expect(window.history.state).toEqual(historyState);
  });

  it('does not clear a newer fragment using an older preview', () => {
    window.history.replaceState(null, '', '/plan#plan=newer');

    render(<FragmentReader />);

    act(() => {
      expect(clearPlanFragment('#plan=older')).toBe(false);
    });

    expect(readFragment()).toBe('#plan=newer');
    expect(window.location.hash).toBe('#plan=newer');
  });

  it('does nothing when no fragment exists', () => {
    render(<FragmentReader />);

    act(() => {
      expect(clearPlanFragment('')).toBe(false);
    });

    expect(readFragment()).toBe('');
    expect(window.location.pathname).toBe('/plan');
  });
});
