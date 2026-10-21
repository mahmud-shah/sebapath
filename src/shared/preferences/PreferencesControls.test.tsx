// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SetupPage } from '@/features/setup/components/SetupPage';
import { preferencesConfig } from '@/shared/config/preferences';
import { bn } from '@/shared/i18n/bn';
import { en } from '@/shared/i18n/en';

import { PreferencesProvider } from './PreferencesProvider';
import { preferencesStore } from './services/preferences-store';

describe('interface preferences', () => {
  let deviceDark: boolean;
  let mediaListeners: Set<() => void>;

  beforeEach(() => {
    deviceDark = false;
    mediaListeners = new Set();

    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        get matches() {
          return deviceDark;
        },
        media: preferencesConfig.systemThemeQuery,
        onchange: null,
        addEventListener: (_event: string, listener: () => void) => {
          mediaListeners.add(listener);
        },
        removeEventListener: (_event: string, listener: () => void) => {
          mediaListeners.delete(listener);
        },
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    preferencesStore.update({ locale: 'bn', theme: 'system' });
    window.localStorage.clear();
    document.documentElement.lang = 'bn';
    delete document.documentElement.dataset.theme;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    preferencesStore.update({ locale: 'bn', theme: 'system' });
    window.localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('starts in Bangla with labelled controls and the device theme', () => {
    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(bn.setup.heading);
    expect(
      screen.getByRole('button', { name: bn.preferences.bn }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByRole('combobox', { name: bn.preferences.theme })).toBeDefined();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('switches language with the keyboard and saves the selection', async () => {
    const user = userEvent.setup();

    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    await user.tab();

    expect(document.activeElement).toBe(
      screen.getByRole('link', { name: bn.navigation.skipToContent }),
    );

    await user.tab();
    await user.tab();
    await user.tab();

    expect(document.activeElement).toBe(screen.getByRole('button', { name: bn.preferences.en }));

    await user.keyboard('{Enter}');

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en.setup.heading);
    expect(document.documentElement.lang).toBe('en');
    expect(document.title).toBe(en.metadata.title);

    const saved: unknown = JSON.parse(
      window.localStorage.getItem(preferencesConfig.storageKey) ?? '{}',
    );

    expect(saved).toEqual({ locale: 'en', theme: 'system' });
  });

  it('restores saved English and dark appearance on mount', () => {
    window.localStorage.setItem(
      preferencesConfig.storageKey,
      JSON.stringify({ locale: 'en', theme: 'dark' }),
    );

    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en.setup.heading);
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('switches and saves explicit dark and light appearances', async () => {
    const user = userEvent.setup();

    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    const select = screen.getByRole('combobox', { name: bn.preferences.theme });

    await user.selectOptions(select, 'dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.selectOptions(select, 'light');
    expect(document.documentElement.dataset.theme).toBe('light');

    const saved: unknown = JSON.parse(
      window.localStorage.getItem(preferencesConfig.storageKey) ?? '{}',
    );

    expect(saved).toEqual({ locale: 'bn', theme: 'light' });
  });

  it('follows changes to the device appearance in system mode', () => {
    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    act(() => {
      deviceDark = true;
      mediaListeners.forEach((listener) => listener());
    });

    expect(document.documentElement.dataset.theme).toBe('dark');

    act(() => {
      deviceDark = false;
      mediaListeners.forEach((listener) => listener());
    });

    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('keeps an explicit light selection when the device changes to dark', async () => {
    const user = userEvent.setup();

    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    await user.selectOptions(screen.getByRole('combobox', { name: bn.preferences.theme }), 'light');

    act(() => {
      deviceDark = true;
      mediaListeners.forEach((listener) => listener());
    });

    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('keeps controls usable when browser storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });

    const user = userEvent.setup();

    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    await user.click(screen.getByRole('button', { name: bn.preferences.en }));
    await user.selectOptions(screen.getByRole('combobox', { name: en.preferences.theme }), 'dark');

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en.setup.heading);
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('recovers from corrupted preferences and accepts changes from another tab', () => {
    window.localStorage.setItem(preferencesConfig.storageKey, '{invalid');

    render(
      <PreferencesProvider>
        <SetupPage />
      </PreferencesProvider>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(bn.setup.heading);

    act(() => {
      window.localStorage.setItem(
        preferencesConfig.storageKey,
        JSON.stringify({ locale: 'en', theme: 'dark' }),
      );

      window.dispatchEvent(
        new StorageEvent('storage', {
          key: preferencesConfig.storageKey,
        }),
      );
    });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en.setup.heading);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
