// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getOfflineMessages } from '@/shared/i18n/get-offline-messages';
import type { Locale } from '@/shared/i18n/types';

import { readSavedAt } from '../utils/read-saved-at';
import { readServedCopy } from '../utils/read-served-copy';
import { OfflineNotice } from './OfflineNotice';

const route = vi.hoisted(() => ({ pathname: '/' }));
const preferences = vi.hoisted(() => ({ locale: 'bn' as Locale }));

vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));
vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({ locale: preferences.locale }),
}));
vi.mock('../utils/read-saved-at', () => ({ readSavedAt: vi.fn() }));
vi.mock('../utils/read-served-copy', () => ({ readServedCopy: vi.fn() }));

const readMock = vi.mocked(readSavedAt);
const servedMock = vi.mocked(readServedCopy);
const SAVED = '2026-12-03T00:30:00.000Z';

function setOnline(value: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
  act(() => {
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
  });
}

function savedText(locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(SAVED));
}

describe('OfflineNotice', () => {
  beforeEach(() => {
    route.pathname = '/';
    preferences.locale = 'bn';
    readMock.mockReset();
    readMock.mockResolvedValue(SAVED);
    servedMock.mockReset();
    servedMock.mockResolvedValue(null);
    vi.stubGlobal('caches', {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.history.replaceState(null, '', '/');
  });

  it('shows nothing while online', () => {
    render(<OfflineNotice />);

    expect(screen.queryByRole('status')).toBeNull();
    expect(readMock).not.toHaveBeenCalled();
  });

  it.each(['bn', 'en'] as const)(
    'explains the offline state with the saved time in %s',
    async (locale) => {
      preferences.locale = locale;
      const text = getOfflineMessages(locale);

      render(<OfflineNotice />);
      setOnline(false);
      await act(async () => undefined);

      const notice = screen.getByRole('status');
      expect(notice.textContent).toContain(text.noticeTitle);
      expect(notice.textContent).toContain(text.noticeDescription);
      expect(notice.textContent).toContain(`${text.savedAt} ${savedText(locale)}`);
      expect(notice.querySelector('time')?.getAttribute('dateTime')).toBe(SAVED);
    },
  );

  it('shows the Dhaka time of the saved copy', async () => {
    preferences.locale = 'en';

    render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    expect(screen.getByRole('status').textContent).toContain('Dec 3, 2026, 6:30 AM');
  });

  it('looks up the current page without its fragment', async () => {
    window.history.replaceState(null, '', '/plan#plan=abc');

    render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    expect(readMock).toHaveBeenCalledExactlyOnceWith(`${window.location.origin}/plan`);
  });

  it('omits the time for a page that was not saved', async () => {
    readMock.mockResolvedValue(null);

    render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    expect(screen.getByRole('status').textContent).toContain(getOfflineMessages('bn').noticeTitle);
    expect(screen.queryByText(getOfflineMessages('bn').savedAt, { exact: false })).toBeNull();
  });

  it('does not show the previous page time after moving to another page', async () => {
    const view = render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    readMock.mockReturnValue(new Promise(() => {}));
    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);

    expect(screen.getByRole('status').querySelector('time')).toBeNull();
  });

  it('ignores a lookup that finishes after the page changed', async () => {
    let finish: (value: string | null) => void = () => undefined;
    readMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    const view = render(<OfflineNotice />);
    setOnline(false);
    readMock.mockResolvedValue(null);
    route.pathname = '/plan';
    window.history.replaceState(null, '', '/plan');
    view.rerender(<OfflineNotice />);
    await act(async () => finish(SAVED));

    expect(screen.getByRole('status').querySelector('time')).toBeNull();
  });

  it('looks up the new page after moving and shows its own time', async () => {
    const view = render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    readMock.mockResolvedValue('2026-12-02T18:00:00.000Z');
    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);
    await act(async () => undefined);

    expect(readMock).toHaveBeenLastCalledWith(`${window.location.origin}/plan`);
    expect(screen.getByRole('status').querySelector('time')?.getAttribute('dateTime')).toBe(
      '2026-12-02T18:00:00.000Z',
    );
  });

  it('keeps the current page time when an earlier lookup finishes late', async () => {
    let finishFirst: (value: string | null) => void = () => undefined;
    readMock.mockReturnValueOnce(
      new Promise((resolve) => {
        finishFirst = resolve;
      }),
    );

    const view = render(<OfflineNotice />);
    setOnline(false);

    readMock.mockResolvedValue('2026-12-02T18:00:00.000Z');
    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);
    await act(async () => undefined);
    await act(async () => finishFirst(SAVED));

    expect(screen.getByRole('status').querySelector('time')?.getAttribute('dateTime')).toBe(
      '2026-12-02T18:00:00.000Z',
    );
  });

  it('works without saved-page storage', () => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, 'caches');

    render(<OfflineNotice />);
    setOnline(false);

    expect(screen.getByRole('status')).toBeDefined();
    expect(readMock).not.toHaveBeenCalled();
  });

  it.each(['bn', 'en'] as const)(
    'explains a saved copy shown without a connection to Sebapath in %s',
    async (locale) => {
      preferences.locale = locale;
      servedMock.mockResolvedValue(SAVED);
      const text = getOfflineMessages(locale);

      render(<OfflineNotice />);
      await act(async () => undefined);

      const notice = screen.getByRole('status');
      expect(notice.textContent).toContain(text.noConnectionTitle);
      expect(notice.textContent).not.toContain(text.noticeTitle);
      expect(notice.textContent).toContain(text.noticeDescription);
      expect(notice.textContent).toContain(`${text.savedAt} ${savedText(locale)}`);
      expect(readMock).not.toHaveBeenCalled();
    },
  );

  it('asks about a saved copy only once for the loaded page', async () => {
    const view = render(<OfflineNotice />);
    await act(async () => undefined);

    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);
    await act(async () => undefined);

    expect(servedMock).toHaveBeenCalledTimes(1);
  });

  it('hides the saved copy notice after moving to another page', async () => {
    servedMock.mockResolvedValue(SAVED);
    const view = render(<OfflineNotice />);
    await act(async () => undefined);

    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps the saved copy notice hidden after returning to the first page', async () => {
    servedMock.mockResolvedValue(SAVED);
    const view = render(<OfflineNotice />);
    await act(async () => undefined);

    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);
    window.history.replaceState(null, '', '/');
    route.pathname = '/';
    view.rerender(<OfflineNotice />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores a saved copy answer that arrives after moving to another page', async () => {
    let finish: (value: string | null) => void = () => undefined;
    servedMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    const view = render(<OfflineNotice />);
    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);
    await act(async () => finish(SAVED));

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores a late saved copy answer even after returning to the first page', async () => {
    let finish: (value: string | null) => void = () => undefined;
    servedMock.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );

    const view = render(<OfflineNotice />);
    window.history.replaceState(null, '', '/plan');
    route.pathname = '/plan';
    view.rerender(<OfflineNotice />);
    await act(async () => finish(SAVED));
    window.history.replaceState(null, '', '/');
    route.pathname = '/';
    view.rerender(<OfflineNotice />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('hides the saved copy notice when only the query changes', async () => {
    servedMock.mockResolvedValue(SAVED);
    const view = render(<OfflineNotice />);
    await act(async () => undefined);

    window.history.replaceState(null, '', '/?page=2');
    view.rerender(<OfflineNotice />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('prefers the saved time of the current page when offline', async () => {
    servedMock.mockResolvedValue('2026-12-01T00:00:00.000Z');

    render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    const notice = screen.getByRole('status');
    expect(notice.textContent).toContain(getOfflineMessages('bn').noticeTitle);
    expect(notice.querySelector('time')?.getAttribute('dateTime')).toBe(SAVED);
  });

  it('shows the saved copy time offline when the page time cannot be read', async () => {
    servedMock.mockResolvedValue(SAVED);
    readMock.mockResolvedValue(null);

    render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);

    expect(screen.getByRole('status').querySelector('time')?.getAttribute('dateTime')).toBe(SAVED);
  });

  it('disappears when the connection returns', async () => {
    render(<OfflineNotice />);
    setOnline(false);
    await act(async () => undefined);
    setOnline(true);

    expect(screen.queryByRole('status')).toBeNull();
  });
});
