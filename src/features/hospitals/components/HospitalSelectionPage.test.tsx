// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { preferencesConfig } from '@/shared/config/preferences';
import { bn } from '@/shared/i18n/bn';
import { en } from '@/shared/i18n/en';
import { getTestDirectoryHref } from '@/shared/lib/navigation/get-test-directory-href';
import { PreferencesProvider } from '@/shared/preferences/PreferencesProvider';

import { fetchPublicHospitals } from '../services/fetch-public-hospitals';
import type { PublicHospital } from '../types/public-hospital';
import { HospitalSelectionPage } from './HospitalSelectionPage';

vi.mock('../services/fetch-public-hospitals', () => ({
  fetchPublicHospitals: vi.fn(),
}));

const fetchHospitalsMock = vi.mocked(fetchPublicHospitals);

const hospital = {
  hospital_id: '10000000-0000-4000-8000-000000000001',
  slug: 'dhaka-medical-college-hospital',
  name_bn: 'ঢাকা মেডিকেল কলেজ হাসপাতাল — ডেমো',
  name_en: 'Dhaka Medical College Hospital — Demo',
  helpline: null,
  helpline_verified_at: null,
  is_demo: true,
  updated_at: '2026-10-21T00:00:00+00:00',
} satisfies PublicHospital;

beforeEach(() => {
  window.localStorage.clear();
  fetchHospitalsMock.mockReset();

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

describe('HospitalSelectionPage', () => {
  it('shows loading before rendering a labelled demo hospital and directory link', async () => {
    let resolveRequest: (value: PublicHospital[]) => void = () => {
      throw new Error('REQUEST_NOT_INITIALIZED');
    };

    fetchHospitalsMock.mockReturnValueOnce(
      new Promise<PublicHospital[]>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    render(
      <PreferencesProvider>
        <HospitalSelectionPage />
      </PreferencesProvider>,
    );

    expect(screen.getByRole('status').textContent).toContain(bn.hospitals.loadingTitle);

    resolveRequest([hospital]);

    await screen.findByRole('heading', {
      level: 2,
      name: hospital.name_bn,
    });

    expect(screen.getByText(bn.hospitals.demoBadge)).toBeDefined();
    expect(screen.getByText(bn.hospitals.demoDescription)).toBeDefined();

    const link = screen.getByRole('link', {
      name: new RegExp(hospital.name_en),
    });

    expect(link.getAttribute('href')).toBe(getTestDirectoryHref(hospital.hospital_id));
  });

  it('shows an empty state when no hospitals are published', async () => {
    fetchHospitalsMock.mockResolvedValueOnce([]);

    render(
      <PreferencesProvider>
        <HospitalSelectionPage />
      </PreferencesProvider>,
    );

    expect(
      await screen.findByRole('heading', {
        name: bn.hospitals.emptyTitle,
      }),
    ).toBeDefined();

    expect(screen.queryByText(bn.hospitals.demoDescription)).toBeNull();
  });

  it('recovers after a failed request and returns focus to the page heading', async () => {
    fetchHospitalsMock
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce([hospital]);

    const user = userEvent.setup();

    render(
      <PreferencesProvider>
        <HospitalSelectionPage />
      </PreferencesProvider>,
    );

    await screen.findByRole('heading', {
      name: bn.hospitals.errorTitle,
    });

    await user.click(screen.getByRole('button', { name: bn.hospitals.retry }));

    await screen.findByRole('heading', {
      level: 2,
      name: hospital.name_bn,
    });

    expect(fetchHospitalsMock).toHaveBeenCalledTimes(2);
    expect(document.activeElement).toBe(
      screen.getByRole('heading', {
        level: 1,
        name: bn.hospitals.heading,
      }),
    );
  });

  it('switches the primary hospital name and page text to English', async () => {
    fetchHospitalsMock.mockResolvedValueOnce([hospital]);

    const user = userEvent.setup();

    render(
      <PreferencesProvider>
        <HospitalSelectionPage />
      </PreferencesProvider>,
    );

    await screen.findByRole('heading', {
      level: 2,
      name: hospital.name_bn,
    });

    await user.click(screen.getByRole('button', { name: bn.preferences.en }));

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: en.hospitals.heading,
      }),
    ).toBeDefined();

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: hospital.name_en,
      }),
    ).toBeDefined();
  });
});
