// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useOnlineStatus } from './use-online-status';

function Probe() {
  return <output>{useOnlineStatus() ? 'online' : 'offline'}</output>;
}

function setOnline(value: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
  act(() => {
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
  });
}

describe('useOnlineStatus', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('follows the browser connection events', () => {
    render(<Probe />);

    expect(screen.getByRole('status').textContent).toBe('online');

    setOnline(false);
    expect(screen.getByRole('status').textContent).toBe('offline');

    setOnline(true);
    expect(screen.getByRole('status').textContent).toBe('online');
  });

  it('starts offline when the browser already is', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    render(<Probe />);

    expect(screen.getByRole('status').textContent).toBe('offline');
  });

  it('renders as online on the server', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    expect(renderToString(<Probe />)).toContain('online');
  });

  it('stops listening after unmounting', () => {
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const view = render(<Probe />);

    view.unmount();

    expect(removeListener).toHaveBeenCalledWith('online', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('offline', expect.any(Function));
  });
});
