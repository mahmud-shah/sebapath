// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { navigationConfig } from '@/shared/config/navigation';
import { preferencesConfig } from '@/shared/config/preferences';
import { bn } from '@/shared/i18n/bn';
import { getOfflineMessages } from '@/shared/i18n/get-offline-messages';
import { PreferencesProvider } from '@/shared/preferences/PreferencesProvider';

import { reloadPage } from '../utils/reload-page';
import { OfflinePage } from './OfflinePage';

vi.mock('../utils/reload-page', () => ({ reloadPage: vi.fn() }));

const reloadMock = vi.mocked(reloadPage);

function renderPage() {
  return render(
    <PreferencesProvider>
      <OfflinePage />
    </PreferencesProvider>,
  );
}

describe('OfflinePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    reloadMock.mockReset();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        media: preferencesConfig.systemThemeQuery,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('explains in Bangla that the page was not saved', () => {
    const text = getOfflineMessages('bn');

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: text.title })).toBeDefined();
    expect(screen.getByText(text.description)).toBeDefined();
    expect(screen.getByRole('link', { name: text.home }).getAttribute('href')).toBe(
      navigationConfig.homeHref,
    );
  });

  it('switches to English', async () => {
    const user = userEvent.setup();
    const text = getOfflineMessages('en');

    renderPage();
    await user.click(screen.getByRole('button', { name: bn.preferences.en }));

    expect(screen.getByRole('heading', { level: 1, name: text.title })).toBeDefined();
    expect(screen.getByText(text.description)).toBeDefined();
    expect(screen.getByRole('link', { name: text.home })).toBeDefined();
  });

  it('reloads the page when asked to try again', async () => {
    const user = userEvent.setup();

    renderPage();
    await user.click(screen.getByRole('button', { name: getOfflineMessages('bn').retry }));

    expect(reloadMock).toHaveBeenCalledTimes(1);
  });
});
