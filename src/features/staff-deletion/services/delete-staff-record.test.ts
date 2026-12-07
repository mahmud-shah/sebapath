import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiConfig } from '@/shared/config/api';
import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import type { StaffDeletionKind } from '../types/staff-deletion';
import { deleteStaffRecord } from './delete-staff-record';

vi.mock('server-only', () => ({}));

vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);

const userId = '98000000-0000-4000-8000-00000000000a';
const hospitalId = '10000000-0000-4000-8000-00000000000a';
const recordId = '20000000-0000-4000-8000-00000000000b';
const input = { hospitalId, recordId, expectedRevision: 3 };

const getUser = vi.fn();
const accessCall = vi.fn();
const deletionCall = vi.fn();
const rpc = vi.fn();

const cookies: Parameters<typeof createStaffServerClient>[0] = {
  getAll: () => [],
  setAll: () => {},
};

const superAdminAccess = { user_id: userId, role: 'super-admin', hospital_ids: [] };

describe('deleteStaffRecord', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    accessCall.mockResolvedValue({ data: superAdminAccess, error: null });
    deletionCall.mockResolvedValue({ data: { status: 'deleted' }, error: null });
    rpc.mockImplementation((name: string) => ({
      abortSignal: name === 'get_staff_access' ? accessCall : deletionCall,
    }));
    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);
  });

  it.each([
    {
      kind: 'department',
      name: 'delete_staff_department',
      args: { p_department_id: recordId },
    },
    { kind: 'room', name: 'delete_staff_room', args: { p_room_id: recordId } },
    { kind: 'test', name: 'delete_staff_test', args: { p_test_id: recordId } },
    {
      kind: 'checklist-item',
      name: 'delete_staff_checklist_item',
      args: { p_item_id: recordId },
    },
    { kind: 'notice', name: 'delete_staff_notice', args: { p_notice_id: recordId } },
  ] satisfies { kind: StaffDeletionKind; name: string; args: Record<string, string> }[])(
    'deletes a $kind with normalized IDs',
    async ({ kind, name, args }) => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');

      await expect(
        deleteStaffRecord(cookies, kind, {
          hospitalId: hospitalId.toUpperCase(),
          recordId: recordId.toUpperCase(),
          expectedRevision: 3,
        }),
      ).resolves.toEqual({ status: 'deleted' });
      expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
      expect(rpc).toHaveBeenNthCalledWith(2, name, {
        p_hospital_id: hospitalId,
        p_expected_revision: 3,
        ...args,
      });
      expect(rpc).toHaveBeenCalledTimes(2);
      expect(timeout).toHaveBeenCalledWith(apiConfig.databaseTimeoutMs);
    },
  );

  it('deletes a hospital by its own ID', async () => {
    await expect(
      deleteStaffRecord(cookies, 'hospital', {
        hospitalId,
        recordId: hospitalId,
        expectedRevision: 0,
      }),
    ).resolves.toEqual({ status: 'deleted' });
    expect(rpc).toHaveBeenNthCalledWith(2, 'delete_staff_hospital', {
      p_hospital_id: hospitalId,
      p_expected_revision: 0,
    });
  });

  it('rejects a hospital deletion naming another record', async () => {
    await expect(deleteStaffRecord(cookies, 'hospital', input)).resolves.toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects invalid input without a database call', async () => {
    await expect(deleteStaffRecord(cookies, 'room', { hospitalId, recordId })).resolves.toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('returns what still uses the record', async () => {
    deletionCall.mockResolvedValue({
      data: { status: 'in-use', usage: { tests: 4, notices: 1, broker_reports: 0 } },
      error: null,
    });

    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({
      status: 'in-use',
      usage: { tests: 4, notices: 1, brokerReports: 0 },
    });
  });

  it('stops when signed out', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({
      status: 'signed-out',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('refuses a hospital admin before writing', async () => {
    accessCall.mockResolvedValue({
      data: { user_id: userId, role: 'hospital-admin', hospital_ids: [hospitalId] },
      error: null,
    });

    await expect(deleteStaffRecord(cookies, 'notice', input)).resolves.toEqual({
      status: 'forbidden',
    });
    expect(rpc).toHaveBeenCalledOnce();
  });

  it('stops when the access belongs to another user', async () => {
    accessCall.mockResolvedValue({
      data: { ...superAdminAccess, user_id: '98000000-0000-4000-8000-00000000000b' },
      error: null,
    });

    await expect(deleteStaffRecord(cookies, 'notice', input)).resolves.toEqual({
      status: 'unavailable',
    });
    expect(rpc).toHaveBeenCalledOnce();
  });

  it.each([
    { message: 'MFA_REQUIRED', status: 'mfa-required' },
    { message: 'STAFF_ACCOUNT_UNAVAILABLE', status: 'account-unavailable' },
    { message: 'Private detail', status: 'unavailable' },
  ])('maps an access error $message to $status', async ({ message, status }) => {
    accessCall.mockResolvedValue({ data: null, error: { code: '42501', message } });

    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({ status });
    expect(rpc).toHaveBeenCalledOnce();
  });

  it.each([
    { kind: 'room', code: '42501', message: 'SUPER_ADMIN_REQUIRED', status: 'forbidden' },
    { kind: 'room', code: '42501', message: 'MFA_REQUIRED', status: 'mfa-required' },
    { kind: 'room', code: '22023', message: 'INVALID_ROOM_DELETION', status: 'invalid' },
    { kind: 'room', code: '22023', message: 'ROOM_NOT_FOUND', status: 'not-found' },
    { kind: 'room', code: '22023', message: 'HOSPITAL_NOT_FOUND', status: 'not-found' },
    { kind: 'room', code: 'P0001', message: 'ROOM_CHANGE_CONFLICT', status: 'conflict' },
    { kind: 'room', code: '22023', message: 'TEST_NOT_FOUND', status: 'outcome-unknown' },
    { kind: 'room', code: 'P0001', message: 'NOTICE_CHANGE_CONFLICT', status: 'outcome-unknown' },
    { kind: 'room', code: 'P0001', message: 'ROOM_NOT_FOUND', status: 'outcome-unknown' },
    { kind: 'room', code: '55P03', message: 'lock timeout', status: 'outcome-unknown' },
    {
      kind: 'checklist-item',
      code: 'P0001',
      message: 'CHECKLIST_ITEM_CHANGE_CONFLICT',
      status: 'conflict',
    },
    {
      kind: 'checklist-item',
      code: '22023',
      message: 'INVALID_CHECKLIST_ITEM_DELETION',
      status: 'invalid',
    },
    { kind: 'department', code: '22023', message: 'DEPARTMENT_NOT_FOUND', status: 'not-found' },
    { kind: 'test', code: 'P0001', message: 'TEST_CHANGE_CONFLICT', status: 'conflict' },
    { kind: 'notice', code: '22023', message: 'NOTICE_NOT_FOUND', status: 'not-found' },
  ] satisfies { kind: StaffDeletionKind; code: string; message: string; status: string }[])(
    'maps $kind $code $message to $status',
    async ({ kind, code, message, status }) => {
      deletionCall.mockResolvedValue({ data: null, error: { code, message } });

      await expect(deleteStaffRecord(cookies, kind, input)).resolves.toEqual({ status });
    },
  );

  it('maps hospital errors', async () => {
    const hospitalInput = { hospitalId, recordId: hospitalId, expectedRevision: 1 };

    deletionCall.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'HOSPITAL_CHANGE_CONFLICT' },
    });
    await expect(deleteStaffRecord(cookies, 'hospital', hospitalInput)).resolves.toEqual({
      status: 'conflict',
    });

    deletionCall.mockResolvedValue({
      data: null,
      error: { code: '22023', message: 'INVALID_HOSPITAL_DELETION' },
    });
    await expect(deleteStaffRecord(cookies, 'hospital', hospitalInput)).resolves.toEqual({
      status: 'invalid',
    });
  });

  it.each([
    { name: 'no data', data: null },
    { name: 'unknown status', data: { status: 'archived' } },
    { name: 'empty usage', data: { status: 'in-use', usage: { tests: 0 } } },
  ])('treats a response with $name as unknown', async ({ data }) => {
    deletionCall.mockResolvedValue({ data, error: null });

    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({
      status: 'outcome-unknown',
    });
  });

  it('separates failures before and after the write', async () => {
    getUser.mockRejectedValue(new Error('offline'));
    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({
      status: 'unavailable',
    });

    getUser.mockResolvedValue({ data: { user: { id: userId, is_anonymous: false } }, error: null });
    accessCall.mockRejectedValue(new Error('timeout'));
    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({
      status: 'unavailable',
    });

    accessCall.mockResolvedValue({ data: superAdminAccess, error: null });
    deletionCall.mockRejectedValue(new Error('timeout'));
    await expect(deleteStaffRecord(cookies, 'room', input)).resolves.toEqual({
      status: 'outcome-unknown',
    });
  });
});
