// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getHospitalNoticesMessages } from '@/shared/i18n/get-hospital-notices-messages';
import type { Locale } from '@/shared/i18n/types';

import type { PublicNotice } from '../types/public-notice';
import { HospitalNotices } from './HospitalNotices';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

const closed: PublicNotice = {
  notice_id: '70000000-0000-4000-8000-000000000001',
  hospital_id: '10000000-0000-4000-8000-000000000001',
  test_id: null,
  room_id: null,
  title_bn: 'এক্স-রে বন্ধ',
  title_en: 'X-ray closed',
  message_bn: 'মেশিন মেরামত চলছে।\nবিকল্প ব্যবস্থা নেই।',
  message_en: 'The machine is under repair.\nThere is no alternative.',
  notice_type: 'service_unavailable',
  starts_at: '2026-11-21T03:00:00+00:00',
  ends_at: '2026-11-22T12:00:00+00:00',
  updated_at: '2026-11-21T03:00:00+00:00',
};

const moved: PublicNotice = {
  ...closed,
  notice_id: '70000000-0000-4000-8000-000000000002',
  title_bn: 'কক্ষ বদল',
  title_en: 'Room moved',
  notice_type: 'relocation',
  ends_at: null,
};

describe('HospitalNotices', () => {
  beforeEach(() => {
    preferences.locale = 'en';
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('shows each notice in %s', (locale) => {
    preferences.locale = locale;
    const messages = getHospitalNoticesMessages(locale);
    const until = new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Dhaka',
    }).format(new Date('2026-11-22T18:00:00+06:00'));

    render(<HospitalNotices notices={[closed, moved]} />);

    expect(screen.getByRole('heading', { level: 2, name: messages.heading })).toBeDefined();

    const [first, second] = screen.getAllByRole('listitem') as [HTMLElement, HTMLElement];
    const title = within(first).getByRole('heading', { level: 3 });

    expect(title.textContent).toBe(locale === 'bn' ? closed.title_bn : closed.title_en);
    expect(title.getAttribute('lang')).toBe(locale);
    expect(within(first).getByText(messages.service_unavailable)).toBeDefined();
    expect(
      within(first).getByText(locale === 'bn' ? closed.message_bn : closed.message_en, {
        normalizer: (text) => text,
      }),
    ).toBeDefined();
    expect(within(first).getByText(until).getAttribute('dateTime')).toBe(closed.ends_at);
    expect(within(second).getByText(messages.relocation)).toBeDefined();
    expect(within(second).queryByText(messages.until, { exact: false })).toBeNull();
  });

  it('shows Dhaka time on a device set to another time zone', () => {
    const deviceTimeZone = process.env.TZ;
    process.env.TZ = 'America/New_York';

    try {
      render(<HospitalNotices notices={[closed]} />);

      expect(screen.getByText('Nov 22, 2026, 6:00 PM')).toBeDefined();
    } finally {
      process.env.TZ = deviceTimeZone;
    }
  });

  it('labels an unknown type as a general notice', () => {
    render(<HospitalNotices notices={[{ ...closed, notice_type: 'holiday' }]} />);

    expect(screen.getByText(getHospitalNoticesMessages('en').general)).toBeDefined();
  });

  it('shows nothing when there are no current notices', () => {
    const { container } = render(<HospitalNotices notices={[]} />);

    expect(container.childElementCount).toBe(0);
  });

  it('says when notices could not be loaded', () => {
    const messages = getHospitalNoticesMessages('en');

    render(<HospitalNotices notices={null} />);

    expect(screen.getByRole('heading', { name: messages.heading })).toBeDefined();
    expect(screen.getByText(messages.unavailable)).toBeDefined();
    expect(screen.queryByRole('list')).toBeNull();
  });
});
