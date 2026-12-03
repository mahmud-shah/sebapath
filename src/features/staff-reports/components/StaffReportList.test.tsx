// @vitest-environment jsdom

import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getReportMessages } from '@/shared/i18n/get-report-messages';
import { getStaffReportsMessages } from '@/shared/i18n/get-staff-reports-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffReports } from '../services/fetch-staff-reports';
import { sendStaffReportStatus } from '../services/send-staff-report-status';
import type {
  ReportStatus,
  StaffReport,
  StaffReportChangeResult,
  StaffReportsResult,
} from '../types/staff-reports';
import { StaffReportList } from './StaffReportList';

const preferences = vi.hoisted(() => ({ locale: 'en' as Locale }));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-reports', () => ({ fetchStaffReports: vi.fn() }));
vi.mock('../services/send-staff-report-status', () => ({ sendStaffReportStatus: vi.fn() }));

const listMock = vi.mocked(fetchStaffReports);
const changeMock = vi.mocked(sendStaffReportStatus);

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';

const roomReport: StaffReport = {
  report_id: '30000000-0000-4000-8000-000000000002',
  room_id: '40000000-0000-4000-8000-000000000001',
  room_name_bn: 'এক্স-রে কক্ষ',
  room_name_en: 'X-ray room',
  room_number: '101',
  place: null,
  category: 'overcharging',
  status: 'new',
  created_at: '2026-11-27T04:15:00.123456+00:00',
  revision: 3,
};

const roomlessReport: StaffReport = {
  report_id: '30000000-0000-4000-8000-000000000001',
  room_id: null,
  room_name_bn: null,
  room_name_en: null,
  room_number: null,
  place: null,
  category: 'broker_solicitation',
  status: 'new',
  created_at: '2026-11-26T18:00:00+00:00',
  revision: 0,
};

const olderReport: StaffReport = {
  ...roomlessReport,
  report_id: '30000000-0000-4000-8000-000000000000',
  category: 'unofficial_payment',
  created_at: '2026-11-20T08:00:00+00:00',
};

const counts = { new: 2, reviewed: 5, closed: 12 };

function page(
  reports: readonly StaffReport[] = [roomReport, roomlessReport],
  hasMore = false,
  pageCounts = counts,
) {
  return {
    status: 'resolved',
    data: {
      user_id: userId,
      hospital_id: hospitalId,
      reports: [...reports],
      has_more: hasMore,
      counts: pageCounts,
    },
  } satisfies StaffReportsResult;
}

function withStatus(report: StaffReport, status: ReportStatus): StaffReport {
  return { ...report, status };
}

function text() {
  return getStaffReportsMessages(preferences.locale);
}

function time(value: string) {
  return new Intl.DateTimeFormat(preferences.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(value));
}

function category(report: StaffReport) {
  return getReportMessages(preferences.locale).categories[report.category];
}

function actionButton(label: string, report: StaffReport) {
  return screen.getByRole('button', {
    name: `${label}: ${category(report)}, ${time(report.created_at)}`,
  });
}

function filter(name: RegExp | string) {
  return within(screen.getByRole('group', { name: text().filters })).getByRole('button', {
    name,
  });
}

function status() {
  return screen.getByRole('status').textContent;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function setup() {
  const onCheckState = vi.fn();
  const view = render(
    <StaffReportList userId={userId} hospitalId={hospitalId} onCheckState={onCheckState} />,
  );
  return { ...view, onCheckState, user: userEvent.setup() };
}

async function ready() {
  await screen.findByText(category(roomReport));
}

describe('StaffReportList', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    listMock.mockReset();
    changeMock.mockReset();
    listMock.mockResolvedValue(page());
    changeMock.mockResolvedValue({
      status: 'saved',
      data: {
        report_id: roomReport.report_id,
        hospital_id: hospitalId,
        status: 'reviewed',
        revision: 4,
      },
    });
  });

  afterEach(cleanup);

  it.each(['bn', 'en'] as const)('lists new reports with their details in %s', async (locale) => {
    preferences.locale = locale;
    const messages = text();
    const number = new Intl.NumberFormat(locale);
    setup();

    expect(status()).toBe(messages.loading);
    expect(filter(messages.new).getAttribute('aria-pressed')).toBe('true');

    await ready();

    expect(listMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId, status: 'new', before: null },
      expect.any(AbortSignal),
    );
    expect(screen.getByRole('heading', { name: messages.heading })).toBeDefined();
    expect(status()).toBe('');
    expect(filter(`${messages.new} (${number.format(2)})`).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(filter(`${messages.reviewed} (${number.format(5)})`).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(filter(`${messages.closed} (${number.format(12)})`).getAttribute('aria-pressed')).toBe(
      'false',
    );

    const [withRoom, withoutRoom] = screen.getAllByRole('listitem');

    expect(withRoom?.textContent).toContain(category(roomReport));
    expect(withRoom?.textContent).toContain(time(roomReport.created_at));
    expect(withRoom?.textContent).toContain(
      locale === 'bn' ? roomReport.room_name_bn : roomReport.room_name_en,
    );
    expect(withRoom?.textContent).toContain(messages.roomNumber);
    expect(withRoom?.textContent).toContain('101');
    expect(withRoom?.textContent).toContain(roomReport.report_id);

    expect(withoutRoom?.textContent).toContain(category(roomlessReport));
    expect(withoutRoom?.textContent).toContain(messages.noPlace);
    expect(withoutRoom?.textContent).not.toContain(messages.roomNumber);
    expect(withoutRoom?.textContent).toContain(roomlessReport.report_id);
  });

  it.each(['bn', 'en'] as const)('names the place of a report in %s', async (locale) => {
    preferences.locale = locale;
    listMock.mockResolvedValue(page([roomReport, { ...roomlessReport, place: 'ticket_counter' }]));
    setup();
    await ready();

    const atCounter = screen.getAllByRole('listitem')[1];

    expect(atCounter?.textContent).toContain(text().place);
    expect(atCounter?.textContent).toContain(getReportMessages(locale).places.ticket_counter);
    expect(atCounter?.textContent).not.toContain(text().noPlace);
    expect(atCounter?.textContent).not.toContain(text().roomNumber);
  });

  it('shows report times in Dhaka time', async () => {
    setup();
    await ready();

    expect(screen.getAllByRole('listitem')[1]?.textContent).toContain('Nov 27, 2026, 12:00 AM');
  });

  it.each([
    { selected: 'new', empty: 'emptyNew' },
    { selected: 'reviewed', empty: 'emptyReviewed' },
    { selected: 'closed', empty: 'emptyClosed' },
  ] as const)('shows the empty $selected state', async ({ selected, empty }) => {
    listMock.mockResolvedValue(page([]));
    const { user } = setup();

    await waitFor(() => expect(status()).toBe(text().emptyNew));

    if (selected !== 'new') {
      await user.click(filter(new RegExp(`^${text()[selected]}`)));
    }

    await waitFor(() => expect(status()).toBe(text()[empty]));
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('loads another status and keeps focus on its filter', async () => {
    const { user } = setup();
    await ready();

    listMock.mockResolvedValue(
      page([withStatus(roomReport, 'reviewed')], false, { ...counts, reviewed: 1 }),
    );

    const reviewed = filter(/^Reviewed/);
    await user.click(reviewed);

    expect(listMock).toHaveBeenLastCalledWith(
      userId,
      { hospitalId, status: 'reviewed', before: null },
      expect.any(AbortSignal),
    );
    expect(listMock.mock.calls[0]?.[2]?.aborted).toBe(true);
    await screen.findByText(category(roomReport));

    expect(filter('Reviewed (1)').getAttribute('aria-pressed')).toBe('true');
    expect(filter('New (2)').getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(filter('Reviewed (1)'));
  });

  it('does not reload when the selected filter is clicked again', async () => {
    const { user } = setup();
    await ready();

    await user.click(filter('New (2)'));

    expect(listMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    { current: 'new', labels: ['markReviewed', 'close'] },
    { current: 'reviewed', labels: ['close', 'reopen'] },
    { current: 'closed', labels: ['reopen'] },
  ] as const)('offers the right actions for $current reports', async ({ current, labels }) => {
    listMock.mockResolvedValue(page([withStatus(roomReport, current)]));
    const { user } = setup();

    if (current !== 'new') {
      await user.click(filter(new RegExp(`^${text()[current]}`)));
    }

    await ready();

    const item = screen.getByRole('listitem');

    expect(
      within(item)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(labels.map((label) => text()[label]));
  });

  it.each([
    { current: 'new', label: 'markReviewed', next: 'reviewed', notice: 'savedReviewed' },
    { current: 'new', label: 'close', next: 'closed', notice: 'savedClosed' },
    { current: 'reviewed', label: 'close', next: 'closed', notice: 'savedClosed' },
    { current: 'reviewed', label: 'reopen', next: 'new', notice: 'savedNew' },
    { current: 'closed', label: 'reopen', next: 'new', notice: 'savedNew' },
  ] as const)(
    'moves a $current report to $next and reloads the list',
    async ({ current, label, next, notice }) => {
      const report = withStatus(roomReport, current);
      listMock.mockResolvedValue(page([report]));
      changeMock.mockResolvedValue({
        status: 'saved',
        data: { report_id: report.report_id, hospital_id: hospitalId, status: next, revision: 4 },
      });
      const { user } = setup();

      if (current !== 'new') {
        await user.click(filter(new RegExp(`^${text()[current]}`)));
      }

      await ready();
      const calls = listMock.mock.calls.length;
      listMock.mockResolvedValue(page([]));

      await user.click(actionButton(text()[label], report));

      expect(changeMock).toHaveBeenCalledExactlyOnceWith({
        hospitalId,
        reportId: report.report_id,
        status: next,
        expectedRevision: 3,
      });
      await waitFor(() => expect(status()).toBe(text()[notice]));
      expect(listMock).toHaveBeenCalledTimes(calls + 1);
      expect(listMock).toHaveBeenLastCalledWith(
        userId,
        { hospitalId, status: current, before: null },
        expect.any(AbortSignal),
      );
      expect(document.activeElement).toBe(filter(new RegExp(`^${text()[current]}`)));
    },
  );

  it('disables every action while a change is saving', async () => {
    const pending = deferred<StaffReportChangeResult>();
    changeMock.mockReturnValue(pending.promise);
    const { user } = setup();
    await ready();

    await user.click(actionButton('Mark as reviewed', roomReport));

    expect(status()).toBe(text().saving);
    for (const button of within(screen.getByRole('list')).getAllByRole('button')) {
      expect(button.hasAttribute('disabled')).toBe(true);
    }

    await user.click(actionButton('Close', roomlessReport));
    expect(changeMock).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve({ status: 'revision-limit' }));

    expect(status()).toBe(text()['revision-limit']);
    expect(actionButton('Close', roomlessReport).hasAttribute('disabled')).toBe(false);
  });

  it.each([
    { result: 'conflict', notice: 'conflict' },
    { result: 'report-not-found', notice: 'conflict' },
    { result: 'outcome-unknown', notice: 'outcome-unknown' },
  ] as const)('reloads after $result', async ({ result, notice }) => {
    changeMock.mockResolvedValue({ status: result });
    const { user } = setup();
    await ready();

    await user.click(actionButton('Close', roomReport));

    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
    await ready();
    expect(status()).toBe(text()[notice]);
  });

  it('treats a thrown change as an uncertain outcome', async () => {
    changeMock.mockRejectedValue(new Error('Network failure'));
    const { user } = setup();
    await ready();

    await user.click(actionButton('Close', roomReport));

    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
    await ready();
    expect(status()).toBe(text()['outcome-unknown']);
  });

  it.each(['invalid', 'unavailable', 'revision-limit'] as const)(
    'keeps the list after %s',
    async (result) => {
      changeMock.mockResolvedValue({ status: result });
      const { user, onCheckState } = setup();
      await ready();

      await user.click(actionButton('Close', roomReport));

      expect(status()).toBe(
        text()[result === 'revision-limit' ? 'revision-limit' : 'saveUnavailable'],
      );
      expect(listMock).toHaveBeenCalledTimes(1);
      expect(onCheckState).not.toHaveBeenCalled();
    },
  );

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'asks for an access check after a %s change',
    async (result) => {
      changeMock.mockResolvedValue({ status: result });
      const { user, onCheckState } = setup();
      await ready();

      await user.click(actionButton('Close', roomReport));

      expect(status()).toBe(text()[result]);
      expect(onCheckState).toHaveBeenCalledTimes(1);
      expect(listMock).toHaveBeenCalledTimes(1);
    },
  );

  it('ignores a change that finishes after the list was closed', async () => {
    const pending = deferred<StaffReportChangeResult>();
    changeMock.mockReturnValue(pending.promise);
    const { user, unmount, onCheckState } = setup();
    await ready();

    await user.click(actionButton('Close', roomReport));
    unmount();

    await act(async () => pending.resolve({ status: 'forbidden' }));

    expect(onCheckState).not.toHaveBeenCalled();
    expect(listMock).toHaveBeenCalledTimes(1);
  });

  it('shows older reports after the last loaded report', async () => {
    listMock.mockResolvedValue(page([roomReport, roomlessReport], true));
    const { user } = setup();
    await ready();

    listMock.mockResolvedValue(page([olderReport], false, { ...counts, new: 3 }));

    await user.click(screen.getByRole('button', { name: text().showMore }));

    expect(listMock).toHaveBeenLastCalledWith(
      userId,
      {
        hospitalId,
        status: 'new',
        before: { createdAt: roomlessReport.created_at, reportId: roomlessReport.report_id },
      },
      expect.any(AbortSignal),
    );
    await screen.findByText(category(olderReport));

    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: text().showMore })).toBeNull();
    expect(filter('New (3)')).toBeDefined();
    expect(status()).toBe('');
  });

  it('disables actions while older reports load', async () => {
    listMock.mockResolvedValue(page([roomReport], true));
    const { user } = setup();
    await ready();

    const pending = deferred<StaffReportsResult>();
    listMock.mockReturnValue(pending.promise);

    await user.click(screen.getByRole('button', { name: text().showMore }));

    expect(status()).toBe(text().loadingMore);
    expect(actionButton('Close', roomReport).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: text().showMore }).hasAttribute('disabled')).toBe(
      true,
    );

    await act(async () => pending.resolve(page([roomlessReport], true)));

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: text().showMore }).hasAttribute('disabled')).toBe(
      false,
    );
  });

  it.each([
    { result: 'unavailable', notice: 'moreUnavailable' },
    { result: 'invalid', notice: 'moreUnavailable' },
    { result: 'hospital-not-found', notice: 'hospital-not-found' },
  ] as const)('keeps loaded reports when more reports are $result', async ({ result, notice }) => {
    listMock.mockResolvedValue(page([roomReport], true));
    const { user, onCheckState } = setup();
    await ready();

    listMock.mockResolvedValue({ status: result });

    await user.click(screen.getByRole('button', { name: text().showMore }));

    expect(status()).toBe(text()[notice]);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button', { name: text().showMore })).toBeDefined();
    expect(onCheckState).not.toHaveBeenCalled();
  });

  it('treats thrown older reports as unavailable', async () => {
    listMock.mockResolvedValue(page([roomReport], true));
    const { user } = setup();
    await ready();

    listMock.mockRejectedValue(new Error('Network failure'));

    await user.click(screen.getByRole('button', { name: text().showMore }));

    expect(status()).toBe(text().moreUnavailable);
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'asks for an access check when more reports are %s',
    async (result) => {
      listMock.mockResolvedValue(page([roomReport], true));
      const { user, onCheckState } = setup();
      await ready();

      listMock.mockResolvedValue({ status: result });

      await user.click(screen.getByRole('button', { name: text().showMore }));

      expect(status()).toBe(text()[result]);
      expect(onCheckState).toHaveBeenCalledTimes(1);
    },
  );

  it('cancels a request for older reports when closed', async () => {
    listMock.mockResolvedValue(page([roomReport], true));
    const { user, unmount, onCheckState } = setup();
    await ready();

    const pending = deferred<StaffReportsResult>();
    listMock.mockReturnValue(pending.promise);

    await user.click(screen.getByRole('button', { name: text().showMore }));
    const signal = listMock.mock.calls[1]?.[2];
    unmount();

    expect(signal?.aborted).toBe(true);
    await act(async () => pending.resolve({ status: 'forbidden' }));
    expect(onCheckState).not.toHaveBeenCalled();
  });

  it.each(['unavailable', 'invalid'] as const)(
    'offers a retry when the list is %s',
    async (result) => {
      listMock.mockResolvedValue({ status: result });
      const { user } = setup();

      await waitFor(() => expect(status()).toBe(text()[result]));
      listMock.mockResolvedValue(page());

      await user.click(screen.getByRole('button', { name: text().retry }));

      await ready();
      expect(listMock).toHaveBeenCalledTimes(2);
    },
  );

  it('treats a thrown list request as unavailable', async () => {
    listMock.mockRejectedValue(new Error('Network failure'));
    setup();

    await waitFor(() => expect(status()).toBe(text().unavailable));
  });

  it('offers a reload when the hospital is missing', async () => {
    listMock.mockResolvedValue({ status: 'hospital-not-found' });
    const { user } = setup();

    await waitFor(() => expect(status()).toBe(text()['hospital-not-found']));

    await user.click(screen.getByRole('button', { name: text().reload }));

    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'offers an access check when the list is %s',
    async (result) => {
      listMock.mockResolvedValue({ status: result });
      const { user, onCheckState } = setup();

      await waitFor(() => expect(status()).toBe(text()[result]));
      expect(screen.queryByRole('button', { name: text().retry })).toBeNull();

      await user.click(screen.getByRole('button', { name: text().checkAccess }));

      expect(onCheckState).toHaveBeenCalledTimes(1);
    },
  );

  it('cancels the list request when closed', () => {
    listMock.mockReturnValue(new Promise<StaffReportsResult>(() => {}));
    const { unmount } = setup();

    const signal = listMock.mock.calls[0]?.[2];
    unmount();

    expect(signal?.aborted).toBe(true);
  });

  it('marks the list busy while loading', async () => {
    const pending = deferred<StaffReportsResult>();
    listMock.mockReturnValue(pending.promise);
    setup();

    expect(screen.getByRole('status').parentElement?.getAttribute('aria-busy')).toBe('true');

    await act(async () => pending.resolve(page()));

    expect(screen.getByRole('status').parentElement?.getAttribute('aria-busy')).toBe('false');
  });
});
