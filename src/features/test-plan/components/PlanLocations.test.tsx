// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getPlanLocationMessages } from '@/shared/i18n/get-plan-location-messages';

import { fetchPlanLocations } from '../services/fetch-plan-locations';
import type { PlanLocationRecord } from '../utils/plan-location.schema';
import { PlanLocations } from './PlanLocations';

vi.mock('../services/fetch-plan-locations', () => ({
  fetchPlanLocations: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstTestId = '40000000-0000-4000-8000-000000000001';
const secondTestId = '40000000-0000-4000-8000-000000000002';
const roomId = '30000000-0000-4000-8000-000000000001';

const testIds = [firstTestId, secondTestId] as const;
const messages = getPlanLocationMessages('en');
const locationsMock = vi.mocked(fetchPlanLocations);

const room = {
  room_id: roomId,
  name_bn: 'নমুনা সংগ্রহের কক্ষ',
  name_en: 'Sample collection room',
  building_name_bn: 'প্রধান ভবন',
  building_name_en: 'Main building',
  floor_number: 0,
  floor_label_bn: null,
  floor_label_en: null,
  room_number: '101',
  directions_bn: 'প্রবেশদ্বার থেকে বামে যান।',
  directions_en: 'Turn left from the entrance.',
};

function makeRecord(testId = firstTestId, nameEn = 'CBC — Demo'): PlanLocationRecord {
  return {
    test_id: testId,
    hospital_id: hospitalId,
    name_bn: 'পরীক্ষা — ডেমো',
    name_en: nameEn,
    room_id: roomId,
    hospital: {
      hospital_id: hospitalId,
      is_demo: true,
    },
    room: { ...room },
  };
}

function renderLocations() {
  return render(<PlanLocations hospitalId={hospitalId} testIds={testIds} locale="en" />);
}

describe('PlanLocations', () => {
  beforeEach(() => {
    locationsMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading without displaying location results prematurely', () => {
    locationsMock.mockImplementation(() => new Promise(() => {}));

    renderLocations();

    expect(screen.getByText(messages.loading)).toBeDefined();
    expect(screen.getByText(messages.limitation)).toBeDefined();
    expect(screen.queryByText(room.name_en)).toBeNull();
    expect(screen.queryByRole('button', { name: messages.retry })).toBeNull();
  });

  it('groups shared rooms once and shows both test links with a demo notice', async () => {
    locationsMock.mockResolvedValue({
      sources: [makeRecord(), makeRecord(secondTestId, 'Blood glucose — Demo')],
      failedTestIds: [],
    });

    renderLocations();

    expect(await screen.findByRole('heading', { name: room.name_en })).toBeDefined();

    expect(screen.getAllByRole('heading', { name: room.name_en })).toHaveLength(1);

    expect(screen.getByText(room.building_name_en)).toBeDefined();
    expect(screen.getByText('0')).toBeDefined();
    expect(screen.getByText('101')).toBeDefined();
    expect(screen.getByText(room.directions_en)).toBeDefined();
    expect(screen.getByText(messages.demo)).toBeDefined();

    expect(screen.getByRole('link', { name: 'CBC — Demo' }).getAttribute('href')).toBe(
      `/hospitals/${hospitalId}/tests/${firstTestId}`,
    );

    expect(screen.getByRole('link', { name: 'Blood glucose — Demo' }).getAttribute('href')).toBe(
      `/hospitals/${hospitalId}/tests/${secondTestId}`,
    );
  });

  it('keeps tests with unavailable room details visible', async () => {
    locationsMock.mockResolvedValue({
      sources: [{ ...makeRecord(), room: null }],
      failedTestIds: [],
    });

    renderLocations();

    expect(await screen.findByRole('heading', { name: messages.missing })).toBeDefined();

    expect(screen.getByText(messages.missingDescription)).toBeDefined();
    expect(screen.getByRole('link', { name: 'CBC — Demo' })).toBeDefined();
    expect(screen.queryByText(room.building_name_en)).toBeNull();
  });

  it('shows an incomplete-data notice while retaining successful locations', async () => {
    locationsMock.mockResolvedValue({
      sources: [makeRecord()],
      failedTestIds: [secondTestId],
    });

    renderLocations();

    expect(await screen.findByText(messages.partial)).toBeDefined();
    expect(screen.getByRole('link', { name: 'CBC — Demo' })).toBeDefined();
    expect(screen.getByRole('button', { name: messages.retry })).toBeDefined();
  });

  it('hides disputed room details while preserving the associated tests', async () => {
    locationsMock.mockResolvedValue({
      sources: [
        makeRecord(),
        {
          ...makeRecord(secondTestId, 'Blood glucose — Demo'),
          room: {
            ...room,
            building_name_en: 'Different building',
          },
        },
      ],
      failedTestIds: [],
    });

    renderLocations();

    expect(await screen.findByText(messages.conflict)).toBeDefined();

    expect(screen.queryByText('Main building')).toBeNull();
    expect(screen.queryByText('Different building')).toBeNull();
    expect(screen.queryByText(room.directions_en)).toBeNull();

    expect(screen.getByRole('link', { name: 'CBC — Demo' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Blood glucose — Demo' })).toBeDefined();
  });

  it('offers retry after a failed load and displays recovered results', async () => {
    const user = userEvent.setup();

    locationsMock.mockRejectedValueOnce(new Error('NETWORK_ERROR')).mockResolvedValueOnce({
      sources: [makeRecord()],
      failedTestIds: [],
    });

    renderLocations();

    expect(await screen.findByText(messages.error)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.retry }));

    expect(await screen.findByRole('link', { name: 'CBC — Demo' })).toBeDefined();

    expect(screen.queryByText(messages.error)).toBeNull();
    expect(locationsMock).toHaveBeenCalledTimes(2);
  });

  it('switches language without reloading the location data', async () => {
    locationsMock.mockResolvedValue({
      sources: [makeRecord()],
      failedTestIds: [],
    });

    const { rerender } = renderLocations();

    await screen.findByRole('heading', { name: room.name_en });

    rerender(<PlanLocations hospitalId={hospitalId} testIds={testIds} locale="bn" />);

    const bangla = getPlanLocationMessages('bn');

    expect(screen.getByRole('heading', { name: bangla.title })).toBeDefined();

    expect(screen.getByRole('heading', { name: room.name_bn })).toBeDefined();

    expect(screen.getByText(room.building_name_bn)).toBeDefined();
    expect(screen.getByText(room.directions_bn)).toBeDefined();
    expect(screen.getByText(bangla.demo)).toBeDefined();
    expect(locationsMock).toHaveBeenCalledTimes(1);
  });
});
