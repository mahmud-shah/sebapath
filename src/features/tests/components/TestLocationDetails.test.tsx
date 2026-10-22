// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getTestDetailMessages } from '@/shared/i18n/get-test-detail-messages';

import { TestLocationDetails } from './TestLocationDetails';

const preferences = vi.hoisted(() => ({
  locale: 'bn' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: preferences.locale,
  }),
}));

type LocationInput = Parameters<typeof TestLocationDetails>[0]['test'];
type HospitalInput = NonNullable<LocationInput['hospital']>;
type RoomInput = NonNullable<LocationInput['room']>;

const hospital: HospitalInput = {
  hospital_id: '10000000-0000-4000-8000-000000000001',
  name_bn: 'নমুনা হাসপাতাল',
  name_en: 'Synthetic hospital',
  is_demo: false,
  helpline: null,
  helpline_verified_at: null,
  map_latitude: 0,
  map_longitude: 0,
  map_target_type: 'hospital',
  map_verified_at: '2026-10-20T00:00:00+00:00',
  updated_at: '2026-10-21T00:00:00+00:00',
};

const room: RoomInput = {
  room_id: '30000000-0000-4000-8000-000000000001',
  name_bn: 'নমুনা পরীক্ষার কক্ষ',
  name_en: 'Synthetic test room',
  building_name_bn: 'নমুনা ভবন',
  building_name_en: 'Synthetic building',
  floor_number: 0,
  floor_label_bn: 'নিচতলা',
  floor_label_en: 'Ground floor',
  room_number: 'TEST-101',
  landmark_bn: 'নমুনা তথ্যকেন্দ্রের পাশে',
  landmark_en: 'Beside the synthetic information desk',
  directions_bn: 'নমুনা প্রবেশপথ → তথ্যকেন্দ্র → পরীক্ষার কক্ষ',
  directions_en: 'Synthetic entrance → Information desk → Test room',
  map_latitude: 1,
  map_longitude: 2,
  map_target_type: 'building',
  map_verified_at: '2026-10-21T00:00:00+00:00',
  updated_at: '2026-10-21T00:00:00+00:00',
};

const location: LocationInput = {
  hospital,
  department: {
    department_id: '20000000-0000-4000-8000-000000000001',
    name_bn: 'নমুনা বিভাগ',
    name_en: 'Synthetic department',
    updated_at: '2026-10-21T00:00:00+00:00',
  },
  room,
};

describe('test location details', () => {
  beforeEach(() => {
    preferences.locale = 'bn';
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the department, building, ground floor, room, and landmark', () => {
    render(<TestLocationDetails test={location} />);

    expect(screen.getByText('নমুনা বিভাগ')).toBeDefined();
    expect(screen.getByText('নমুনা ভবন')).toBeDefined();
    expect(screen.getByText('নিচতলা')).toBeDefined();
    expect(screen.getByText('TEST-101')).toBeDefined();
    expect(screen.getByText('নমুনা তথ্যকেন্দ্রের পাশে')).toBeDefined();
  });

  it('prefers the room building map and keeps the indoor directions', () => {
    const messages = getTestDetailMessages('bn');
    const { container } = render(<TestLocationDetails test={location} />);

    const link = screen.getByRole('link', {
      name: messages.buildingMap,
    });
    const url = new URL(link.getAttribute('href') ?? '');

    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(url.origin).toBe('https://www.google.com');
    expect(url.pathname).toBe('/maps/search/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('query')).toBe('1,2');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(screen.getByText(messages.mapExplanation)).toBeDefined();
    expect(screen.getByText('নমুনা প্রবেশপথ → তথ্যকেন্দ্র → পরীক্ষার কক্ষ')).toBeDefined();
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(room.map_verified_at);
  });

  it('labels an entrance destination as an entrance', () => {
    const messages = getTestDetailMessages('bn');

    render(
      <TestLocationDetails
        test={{
          ...location,
          room: {
            ...room,
            map_target_type: 'entrance',
          },
        }}
      />,
    );

    expect(
      screen.getByRole('link', {
        name: messages.entranceMap,
      }),
    ).toBeDefined();
    expect(
      screen.queryByRole('link', {
        name: messages.buildingMap,
      }),
    ).toBeNull();
  });

  it('falls back to the hospital map when the room map is unverified', () => {
    const messages = getTestDetailMessages('bn');
    const { container } = render(
      <TestLocationDetails
        test={{
          ...location,
          room: {
            ...room,
            map_verified_at: null,
          },
        }}
      />,
    );

    const link = screen.getByRole('link', {
      name: messages.hospitalMap,
    });
    const url = new URL(link.getAttribute('href') ?? '');

    expect(url.searchParams.get('query')).toBe('0,0');
    expect(container.querySelector('time')?.getAttribute('datetime')).toBe(
      hospital.map_verified_at,
    );
    expect(screen.getByText('নমুনা প্রবেশপথ → তথ্যকেন্দ্র → পরীক্ষার কক্ষ')).toBeDefined();
  });

  it('keeps text directions when neither destination has a valid map', () => {
    const { container } = render(
      <TestLocationDetails
        test={{
          ...location,
          hospital: {
            ...hospital,
            map_verified_at: null,
          },
          room: {
            ...room,
            map_verified_at: null,
          },
        }}
      />,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('time')).toBeNull();
    expect(screen.getByText('নমুনা প্রবেশপথ → তথ্যকেন্দ্র → পরীক্ষার কক্ষ')).toBeDefined();
  });

  it('hides map links for demo hospitals even when coordinates are present', () => {
    render(
      <TestLocationDetails
        test={{
          ...location,
          hospital: {
            ...hospital,
            is_demo: true,
          },
        }}
      />,
    );

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('নমুনা প্রবেশপথ → তথ্যকেন্দ্র → পরীক্ষার কক্ষ')).toBeDefined();
  });

  it('shows unknown room details while retaining the hospital map', () => {
    const messages = getTestDetailMessages('bn');

    render(
      <TestLocationDetails
        test={{
          ...location,
          room: null,
        }}
      />,
    );

    expect(screen.getByText('নমুনা বিভাগ')).toBeDefined();
    expect(screen.getAllByText(messages.unknown)).toHaveLength(4);
    expect(screen.getByText(messages.directionsUnknown)).toBeDefined();
    expect(
      screen.getByRole('link', {
        name: messages.hospitalMap,
      }),
    ).toBeDefined();
  });

  it('preserves the language of English fallback directions', () => {
    render(
      <TestLocationDetails
        test={{
          ...location,
          room: {
            ...room,
            directions_bn: null,
          },
        }}
      />,
    );

    expect(
      screen.getByText('Synthetic entrance → Information desk → Test room').getAttribute('lang'),
    ).toBe('en');
  });

  it('renders English location labels and values when English is selected', () => {
    preferences.locale = 'en';
    const messages = getTestDetailMessages('en');

    render(<TestLocationDetails test={location} />);

    expect(
      screen.getByRole('heading', {
        name: messages.locationHeading,
      }),
    ).toBeDefined();
    expect(screen.getByText('Synthetic department').getAttribute('lang')).toBe('en');
    expect(screen.getByText('Synthetic building')).toBeDefined();
    expect(screen.getByText('Ground floor')).toBeDefined();
    expect(
      screen.getByRole('link', {
        name: messages.buildingMap,
      }),
    ).toBeDefined();
  });

  /**it('renders nothing when the hospital is unavailable', () => {
    const { container } = render(
      <TestLocationDetails
        test={{
          ...location,
          hospital: null,
        }}
      />,
    );

    expect(container.innerHTML).toBe('');
  }); **/
});
