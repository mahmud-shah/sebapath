import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffTestChecklistItems } from './save-staff-test-checklist-items';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/supabase/create-staff-server-client', () => ({
  createStaffServerClient: vi.fn(),
}));

const createClient = vi.mocked(createStaffServerClient);
const getUser = vi.fn();
const rpc = vi.fn();
const accessRequest = vi.fn();
const saveRequest = vi.fn();
const cookies = { getAll: vi.fn(() => []), setAll: vi.fn() };

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const testId = '40000000-0000-4000-8000-000000000001';
const otherTestId = '40000000-0000-4000-8000-000000000002';
const cardId = '60000000-0000-4000-8000-000000000001';
const slipId = '60000000-0000-4000-8000-000000000002';
const reportsId = '60000000-0000-4000-8000-000000000003';

const change = {
  hospitalId,
  testId,
  expectedItemIds: [cardId],
  itemIds: [slipId, cardId],
};

const saved = {
  hospital_id: hospitalId,
  test_id: testId,
  item_ids: [cardId, slipId],
};

function access(role: 'super-admin' | 'hospital-admin' | 'none', hospitalIds: string[] = []) {
  return {
    data: { user_id: userId, role, hospital_ids: hospitalIds },
    error: null,
  };
}

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('saveStaffTestChecklistItems', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    createClient.mockReturnValue({
      auth: { getUser },
      rpc,
    } as unknown as ReturnType<typeof createStaffServerClient>);

    getUser.mockResolvedValue({
      data: { user: { id: userId, is_anonymous: false } },
      error: null,
    });

    accessRequest.mockResolvedValue(access('super-admin'));
    saveRequest.mockResolvedValue({ data: saved, error: null });

    rpc.mockImplementation((name: string) => {
      if (name === 'get_staff_access') {
        return { abortSignal: accessRequest };
      }
      if (name === 'save_staff_test_checklist_items') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it.each([
    { ...change, testId: 'invalid' },
    { ...change, itemIds: [cardId, cardId.toUpperCase()] },
    { ...change, itemIds: ['invalid'] },
    { ...change, expectedItemIds: undefined },
  ])('rejects invalid input before creating a client', async (input) => {
    expect(await saveStaffTestChecklistItems(cookies, input)).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses caller cookies and sends the loaded and new lists in database form', async () => {
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({
      status: 'saved',
      data: saved,
    });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_test_checklist_items', {
      p_hospital_id: hospitalId,
      p_test_id: testId,
      p_expected_item_ids: [cardId],
      p_item_ids: [slipId, cardId],
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends normalized IDs', async () => {
    await saveStaffTestChecklistItems(cookies, {
      ...change,
      hospitalId: hospitalId.toUpperCase(),
      expectedItemIds: [cardId.toUpperCase()],
      itemIds: [slipId.toUpperCase(), cardId],
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_test_checklist_items',
      expect.objectContaining({
        p_hospital_id: hospitalId,
        p_expected_item_ids: [cardId],
        p_item_ids: [slipId, cardId],
      }),
    );
  });

  it('accepts removing every item', async () => {
    const data = { ...saved, item_ids: [] };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffTestChecklistItems(cookies, { ...change, itemIds: [] })).toEqual({
      status: 'saved',
      data,
    });
  });

  it('allows an administrator assigned to the hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({
      status: 'saved',
      data: saved,
    });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects a caller without hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  ])('handles access rejection %s before writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT', 'conflict'],
    ['22023', 'INVALID_TEST_CHECKLIST_ITEMS_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
    ['22023', 'CHECKLIST_ITEM_NOT_FOUND', 'checklist-item-not-found'],
  ])('maps save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT'],
    ['22023', 'TEST_CHECKLIST_ITEMS_CHANGE_CONFLICT'],
    ['P0001', 'TEST_NOT_FOUND'],
    ['P0001', 'CHECKLIST_ITEM_NOT_FOUND'],
    ['22023', 'INVALID_TEST_CHANGE'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error %s/%s as uncertain', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({
      status: 'outcome-unknown',
    });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each<{ name: string; data: unknown }>([
    { name: 'another hospital', data: { ...saved, hospital_id: otherHospitalId } },
    { name: 'another test', data: { ...saved, test_id: otherTestId } },
    { name: 'a missing item', data: { ...saved, item_ids: [cardId] } },
    { name: 'an extra item', data: { ...saved, item_ids: [cardId, slipId, reportsId] } },
    { name: 'a different item', data: { ...saved, item_ids: [cardId, reportsId] } },
    { name: 'a repeated item', data: { ...saved, item_ids: [cardId, cardId] } },
    { name: 'a caller field', data: { ...saved, user_id: userId } },
    { name: 'no data', data: null },
  ])('rejects a saved response with $name', async ({ data }) => {
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({
      status: 'outcome-unknown',
    });
  });

  it('accepts the saved items in any order', async () => {
    const data = { ...saved, item_ids: [slipId, cardId] };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status: 'saved', data });
  });

  it('handles client creation failure before a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });

    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status: 'unavailable' });
  });

  it('handles an access timeout before a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry after losing a save response',
    async (error) => {
      saveRequest.mockRejectedValue(error);

      expect(await saveStaffTestChecklistItems(cookies, change)).toEqual({
        status: 'outcome-unknown',
      });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
