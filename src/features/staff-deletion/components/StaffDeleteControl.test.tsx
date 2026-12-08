// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import type { Locale } from '@/shared/i18n/types';

import { sendStaffDeletion } from '../services/send-staff-deletion';
import type { StaffDeletionKind, StaffDeletionResult } from '../types/staff-deletion';
import { StaffDeleteControl } from './StaffDeleteControl';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

const sendMock = vi.mocked(sendStaffDeletion);

const hospitalId = '10000000-0000-4000-8000-000000000001';
const recordId = '20000000-0000-4000-8000-000000000001';

function messages() {
  return getStaffDeletionMessages(preferences.locale);
}

function setup(overrides: Partial<{ kind: StaffDeletionKind; disabled: boolean }> = {}) {
  const props = {
    kind: overrides.kind ?? ('room' as StaffDeletionKind),
    hospitalId,
    recordId,
    expectedRevision: 5,
    disabled: overrides.disabled ?? false,
    onActiveChange: vi.fn(),
    onDeleted: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return { ...render(<StaffDeleteControl {...props} />), props };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });

  return { promise, resolve };
}

async function openAndConfirm() {
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: messages().delete }));
  await user.click(screen.getByRole('button', { name: messages().confirm }));

  return user;
}

describe('StaffDeleteControl', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    sendMock.mockReset();
    sendMock.mockResolvedValue({ status: 'deleted' });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('asks before deleting in %s', async (locale) => {
    preferences.locale = locale;
    const user = userEvent.setup();
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages().delete }));

    expect(screen.getByRole('group', { name: messages().question.room })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: messages().cancel }));
    expect(props.onActiveChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it.each([
    'hospital',
    'department',
    'room',
    'test',
    'checklist-item',
    'notice',
  ] satisfies StaffDeletionKind[])('names the %s in the question', async (kind) => {
    const user = userEvent.setup();
    setup({ kind });

    await user.click(screen.getByRole('button', { name: messages().delete }));

    expect(screen.getByText(messages().question[kind])).toBeTruthy();
  });

  it('cancels without deleting', async () => {
    const user = userEvent.setup();
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages().delete }));
    await user.click(screen.getByRole('button', { name: messages().cancel }));

    expect(screen.queryByText(messages().question.room)).toBeNull();
    expect(screen.getByRole('button', { name: messages().delete })).toBeTruthy();
    expect(props.onActiveChange).toHaveBeenLastCalledWith(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('cannot start while disabled', () => {
    setup({ disabled: true });

    expect(
      (screen.getByRole('button', { name: messages().delete }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('deletes the loaded revision once and reports the deletion', async () => {
    const pending = deferred<StaffDeletionResult>();
    sendMock.mockReturnValue(pending.promise);
    const user = userEvent.setup();
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages().delete }));
    await user.click(screen.getByRole('button', { name: messages().confirm }));
    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(screen.getByRole('status').textContent).toBe(messages().deleting);
    expect(
      (screen.getByRole('button', { name: messages().cancel }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(sendMock).toHaveBeenCalledExactlyOnceWith('room', {
      hospitalId,
      recordId,
      expectedRevision: 5,
    });

    await act(async () => {
      pending.resolve({ status: 'deleted' });
      await pending.promise;
    });

    expect(props.onDeleted).toHaveBeenCalledOnce();
    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('lists only what still uses the record and allows another attempt', async () => {
    sendMock.mockResolvedValue({
      status: 'in-use',
      usage: { tests: 4, notices: 1, brokerReports: 0 },
    });
    const { props } = setup();

    await openAndConfirm();

    const status = screen.getByRole('status');
    expect(status.textContent).toContain(messages().inUse.room);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      `${messages().usage.tests}: 4`,
      `${messages().usage.notices}: 1`,
    ]);
    expect(status.textContent).toContain(messages().inUseHint);
    expect(status.textContent).not.toContain(messages().reportsHint);
    expect(props.onActiveChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole('button', { name: messages().delete })).toBeTruthy();
  });

  it('explains that patient reports keep a record', async () => {
    preferences.locale = 'bn';
    sendMock.mockResolvedValue({ status: 'in-use', usage: { brokerReports: 12 } });
    setup();

    await openAndConfirm();

    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      `${messages().usage.brokerReports}: ১২`,
    ]);
    expect(screen.getByRole('status').textContent).toContain(messages().reportsHint);
  });

  it('allows another attempt when nothing changed', async () => {
    sendMock.mockResolvedValue({ status: 'unavailable' });
    const { props } = setup();

    await openAndConfirm();

    expect(screen.getByRole('status').textContent).toBe(messages().unavailable);
    expect(screen.getByRole('button', { name: messages().delete })).toBeTruthy();
    expect(props.onActiveChange).toHaveBeenLastCalledWith(false);
  });

  it.each(['invalid', 'not-found', 'conflict', 'outcome-unknown'] as const)(
    'requires the current list after %s',
    async (status) => {
      sendMock.mockResolvedValue({ status });
      const { props } = setup();
      const user = await openAndConfirm();

      expect(screen.getByRole('status').textContent).toBe(messages()[status]);
      expect(screen.queryByRole('button', { name: messages().delete })).toBeNull();
      expect(props.onActiveChange).toHaveBeenLastCalledWith(true);

      await user.click(screen.getByRole('button', { name: messages().reload }));

      expect(props.onReload).toHaveBeenCalledOnce();
      expect(props.onDeleted).not.toHaveBeenCalled();
    },
  );

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'asks for an access check after %s',
    async (status) => {
      sendMock.mockResolvedValue({ status });
      const { props } = setup();
      const user = await openAndConfirm();

      expect(screen.getByRole('status').textContent).toBe(messages()[status]);
      expect(screen.queryByRole('button', { name: messages().reload })).toBeNull();

      await user.click(screen.getByRole('button', { name: messages().checkAccess }));

      expect(props.onCheckState).toHaveBeenCalledOnce();
      expect(props.onActiveChange).toHaveBeenLastCalledWith(true);
    },
  );

  it('treats an unexpected rejection as an uncertain outcome', async () => {
    sendMock.mockRejectedValue(new Error('offline'));
    setup();

    await openAndConfirm();

    expect(screen.getByRole('status').textContent).toBe(messages()['outcome-unknown']);
    expect(screen.getByRole('button', { name: messages().reload })).toBeTruthy();
  });

  it('ignores a response after unmounting', async () => {
    const pending = deferred<StaffDeletionResult>();
    sendMock.mockReturnValue(pending.promise);
    const { props, unmount } = setup();

    await openAndConfirm();
    unmount();

    await act(async () => {
      pending.resolve({ status: 'deleted' });
      await pending.promise;
    });

    expect(props.onDeleted).not.toHaveBeenCalled();
  });
});
