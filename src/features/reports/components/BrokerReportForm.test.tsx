// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reportsBn } from '@/shared/i18n/reports.bn';
import { reportsEn } from '@/shared/i18n/reports.en';
import { PublicApiError } from '@/shared/lib/http/public-api-error';

import { sendBrokerReport } from '../services/send-broker-report';
import { placeChoice, roomChoice } from '../utils/report-location';
import { BrokerReportForm } from './BrokerReportForm';

const preferences = vi.hoisted(() => ({
  locale: 'bn' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({
    locale: preferences.locale,
  }),
}));

vi.mock('../services/send-broker-report', () => ({
  sendBrokerReport: vi.fn(),
}));

const hospitalId = '10000000-0000-4000-8000-000000000001';
const reportId = '70000000-0000-4000-8000-000000000001';
const sendMock = vi.mocked(sendBrokerReport);

const room = {
  room_id: '30000000-0000-4000-8000-000000000001',
  name_bn: 'নমুনা রুম',
  name_en: 'Synthetic room',
  room_number: 'TEST-101',
};

const rooms = [
  {
    room_id: '30000000-0000-4000-8000-000000000003',
    name_bn: 'খ রুম',
    name_en: 'Zeta room',
    room_number: '3',
  },
  room,
  {
    room_id: '30000000-0000-4000-8000-000000000002',
    name_bn: 'ক রুম',
    name_en: 'Alpha room',
    room_number: '2',
  },
];

function renderForm(isDemo = false) {
  return render(
    <BrokerReportForm hospitalId={hospitalId} isDemo={isDemo} room={room} rooms={rooms} />,
  );
}

function locationSelect() {
  return screen.getByRole('combobox', {
    name: preferences.locale === 'bn' ? reportsBn.locationLabel : reportsEn.locationLabel,
  });
}

function groups() {
  return [...locationSelect().querySelectorAll('optgroup')].map((group) => ({
    label: group.label,
    options: [...group.querySelectorAll('option')].map((option) => option.textContent),
  }));
}

describe('BrokerReportForm', () => {
  beforeEach(() => {
    preferences.locale = 'bn';
    sendMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('asks only for category and optional location, without free-text fields', () => {
    renderForm();

    expect(screen.getAllByRole('combobox')).toHaveLength(2);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText(reportsBn.privacy)).toBeDefined();
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('requires a category before sending', async () => {
    const user = userEvent.setup();

    renderForm();

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    expect(screen.getByText(reportsBn.validationDescription)).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
    );
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('submits without a room unless the user selects one', async () => {
    const user = userEvent.setup();
    sendMock.mockResolvedValue(reportId);

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'overcharging',
    );

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    expect(await screen.findByText(reportsBn.successTitle)).toBeDefined();
    expect(screen.getByText(reportId)).toBeDefined();

    expect(sendMock).toHaveBeenCalledWith(
      hospitalId,
      { category: 'overcharging' },
      expect.any(AbortSignal),
    );

    expect(screen.queryByRole('button', { name: reportsBn.submit })).toBeNull();
  });

  it('includes the room only after explicit selection', async () => {
    const user = userEvent.setup();
    sendMock.mockResolvedValue(reportId);

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'unofficial_payment',
    );

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.locationLabel }),
      roomChoice(room.room_id),
    );

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    await screen.findByText(reportsBn.successTitle);

    expect(sendMock).toHaveBeenCalledWith(
      hospitalId,
      {
        category: 'unofficial_payment',
        room_id: room.room_id,
      },
      expect.any(AbortSignal),
    );
  });

  it('offers the test room, common places and the other rooms by name', () => {
    renderForm();

    expect(locationSelect().querySelector('option')?.textContent).toBe(
      reportsBn.locationUnspecified,
    );
    expect(groups()).toEqual([
      { label: reportsBn.testRoomGroup, options: ['নমুনা রুম (TEST-101)'] },
      { label: reportsBn.placesGroup, options: Object.values(reportsBn.places) },
      { label: reportsBn.otherRoomsGroup, options: ['ক রুম (2)', 'খ রুম (3)'] },
    ]);
  });

  it('sorts the other rooms by their English names in English', () => {
    preferences.locale = 'en';

    renderForm();

    expect(groups()[2]).toEqual({
      label: reportsEn.otherRoomsGroup,
      options: ['Alpha room (2)', 'Zeta room (3)'],
    });
  });

  it('offers common places when the hospital rooms could not be loaded', () => {
    render(<BrokerReportForm hospitalId={hospitalId} isDemo={false} room={null} rooms={null} />);

    expect(groups()).toEqual([
      { label: reportsBn.placesGroup, options: Object.values(reportsBn.places) },
    ]);
  });

  it.each([
    {
      name: 'a common place',
      choice: placeChoice('ticket_counter'),
      sent: { place: 'ticket_counter' },
    },
    {
      name: 'another room',
      choice: roomChoice('30000000-0000-4000-8000-000000000002'),
      sent: { room_id: '30000000-0000-4000-8000-000000000002' },
    },
  ])('sends $name as the location', async ({ choice, sent }) => {
    const user = userEvent.setup();
    sendMock.mockResolvedValue(reportId);

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'broker_solicitation',
    );
    await user.selectOptions(locationSelect(), choice);
    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    await screen.findByText(reportsBn.successTitle);

    expect(sendMock).toHaveBeenCalledWith(
      hospitalId,
      { category: 'broker_solicitation', ...sent },
      expect.any(AbortSignal),
    );
  });

  it('prevents repeated clicks while a request is pending', async () => {
    const user = userEvent.setup();
    let complete: ((value: string) => void) | undefined;

    sendMock.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          complete = resolve;
        }),
    );

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'overcharging',
    );

    await user.dblClick(screen.getByRole('button', { name: reportsBn.submit }));

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(
      (
        screen.getByRole('button', {
          name: reportsBn.submitting,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    await act(async () => {
      complete?.(reportId);
    });

    expect(await screen.findByText(reportsBn.successTitle)).toBeDefined();
  });

  it('explains rate limiting', async () => {
    const user = userEvent.setup();
    sendMock.mockRejectedValue(new PublicApiError('HTTP_ERROR', 429));

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'overcharging',
    );

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    expect(await screen.findByText(reportsBn.rateTitle)).toBeDefined();
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('does not claim a network failure means the report was unsaved', async () => {
    const user = userEvent.setup();
    sendMock.mockRejectedValue(new PublicApiError('NETWORK_ERROR'));

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'overcharging',
    );

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    expect(await screen.findByText(reportsBn.uncertainTitle)).toBeDefined();
    expect(screen.getByText(reportsBn.uncertainDescription)).toBeDefined();
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('renders translated categories in English', () => {
    preferences.locale = 'en';

    renderForm();

    expect(screen.getByRole('heading', { name: reportsEn.heading })).toBeDefined();
    expect(
      screen.getByRole('option', {
        name: reportsEn.categories.overcharging,
      }),
    ).toBeDefined();
  });

  it('cancels an in-flight request when the form unmounts', async () => {
    const user = userEvent.setup();

    sendMock.mockImplementation(() => new Promise<string>(() => {}));

    const { unmount } = renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'overcharging',
    );

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    await waitFor(() => {
      expect(sendMock).toHaveBeenCalledTimes(1);
    });

    const signal = sendMock.mock.calls[0]?.[2];

    expect(signal?.aborted).toBe(false);

    unmount();

    expect(signal?.aborted).toBe(true);
  });

  it('clearly identifies demo submissions', () => {
    renderForm(true);

    expect(screen.getByText(reportsBn.demoNotice)).toBeDefined();
  });

  it('explains rejected input without claiming success', async () => {
    const user = userEvent.setup();
    sendMock.mockRejectedValue(new PublicApiError('HTTP_ERROR', 400));

    renderForm();

    await user.selectOptions(
      screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
      'overcharging',
    );

    await user.click(screen.getByRole('button', { name: reportsBn.submit }));

    expect(await screen.findByText(reportsBn.rejectedTitle)).toBeDefined();
    expect(screen.queryByText(reportsBn.successTitle)).toBeNull();
  });

  describe('while offline', () => {
    function setOnline(value: boolean) {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);
      act(() => {
        window.dispatchEvent(new Event(value ? 'online' : 'offline'));
      });
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('does not send, explains why and keeps the choices', async () => {
      const user = userEvent.setup();

      renderForm();
      setOnline(false);
      await user.selectOptions(
        screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
        'overcharging',
      );
      await user.selectOptions(
        screen.getByRole('combobox', { name: reportsBn.locationLabel }),
        roomChoice(room.room_id),
      );
      await user.click(screen.getByRole('button', { name: reportsBn.submit }));

      expect(screen.getByRole('status').textContent).toContain(reportsBn.offlineTitle);
      expect(screen.getByText(reportsBn.offlineDescription)).toBeDefined();
      expect(sendMock).not.toHaveBeenCalled();
      expect(
        (screen.getByRole('combobox', { name: reportsBn.categoryLabel }) as HTMLSelectElement)
          .value,
      ).toBe('overcharging');
      expect(
        (screen.getByRole('combobox', { name: reportsBn.locationLabel }) as HTMLSelectElement)
          .value,
      ).toBe(roomChoice(room.room_id));
    });

    it('checks the category before the connection', async () => {
      const user = userEvent.setup();

      renderForm();
      setOnline(false);
      await user.click(screen.getByRole('button', { name: reportsBn.submit }));

      expect(screen.getByText(reportsBn.validationDescription)).toBeDefined();
      expect(screen.queryByText(reportsBn.offlineTitle)).toBeNull();
    });

    it('clears the message when the connection returns and sends on request', async () => {
      const user = userEvent.setup();
      sendMock.mockResolvedValue(reportId);

      renderForm();
      setOnline(false);
      await user.selectOptions(
        screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
        'overcharging',
      );
      await user.click(screen.getByRole('button', { name: reportsBn.submit }));
      setOnline(true);

      expect(screen.queryByText(reportsBn.offlineTitle)).toBeNull();

      await user.click(screen.getByRole('button', { name: reportsBn.submit }));

      expect(await screen.findByText(reportsBn.successTitle)).toBeDefined();
      expect(sendMock).toHaveBeenCalledTimes(1);
    });

    it('does not show an old offline message after going offline again', async () => {
      const user = userEvent.setup();
      sendMock.mockImplementation(() => new Promise(() => {}));

      renderForm();
      setOnline(false);
      await user.selectOptions(
        screen.getByRole('combobox', { name: reportsBn.categoryLabel }),
        'overcharging',
      );
      await user.click(screen.getByRole('button', { name: reportsBn.submit }));
      setOnline(true);
      await user.click(screen.getByRole('button', { name: reportsBn.submit }));
      setOnline(false);

      expect(screen.queryByText(reportsBn.offlineTitle)).toBeNull();
    });
  });
});
