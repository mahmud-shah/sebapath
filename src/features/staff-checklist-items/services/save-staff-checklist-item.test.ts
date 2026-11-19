import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffChecklistItem } from './save-staff-checklist-item';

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
const itemId = 'a2000000-0000-4000-8000-000000000001';
const otherItemId = 'a2000000-0000-4000-8000-000000000002';

const change = {
  hospitalId,
  itemId: null,
  slug: 'previous-reports',
  nameBn: 'আগের রিপোর্ট',
  nameEn: 'Previous reports',
  descriptionBn: null,
  descriptionEn: null,
  isActive: true,
  expectedRevision: null,
};

const saved = {
  item_id: itemId,
  hospital_id: hospitalId,
  slug: change.slug,
  name_bn: change.nameBn,
  name_en: change.nameEn,
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 0,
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

describe('saveStaffChecklistItem', () => {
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
      if (name === 'save_staff_checklist_item') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it('rejects invalid input before creating a client', async () => {
    expect(await saveStaffChecklistItem(cookies, { ...change, expectedRevision: 0 })).toEqual({
      status: 'invalid',
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('creates an item with the caller cookie adapter and exact RPC parameters', async () => {
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'saved', data: saved });
    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_checklist_item', {
      p_hospital_id: hospitalId,
      p_item_id: null,
      p_slug: change.slug,
      p_name_bn: change.nameBn,
      p_name_en: change.nameEn,
      p_description_bn: null,
      p_description_en: null,
      p_is_active: true,
      p_expected_revision: null,
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends normalized names', async () => {
    expect(
      await saveStaffChecklistItem(cookies, { ...change, nameEn: '  Previous reports  ' }),
    ).toEqual({ status: 'saved', data: saved });
    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_checklist_item',
      expect.objectContaining({ p_name_en: 'Previous reports' }),
    );
  });

  it('sends a description in both languages', async () => {
    const described = {
      ...saved,
      description_bn: 'মূল কপি সঙ্গে আনুন',
      description_en: 'Bring the original copy',
    };
    saveRequest.mockResolvedValue({ data: described, error: null });

    expect(
      await saveStaffChecklistItem(cookies, {
        ...change,
        descriptionBn: 'মূল কপি সঙ্গে আনুন',
        descriptionEn: 'Bring the original copy',
      }),
    ).toEqual({ status: 'saved', data: described });
    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_checklist_item',
      expect.objectContaining({
        p_description_bn: 'মূল কপি সঙ্গে আনুন',
        p_description_en: 'Bring the original copy',
      }),
    );
  });

  it('allows an administrator assigned to the requested hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'saved', data: saved });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects access without the requested hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
      expect(rpc).toHaveBeenCalledTimes(1);
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles %s before the write', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
  ])('handles the access rejection %s without writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'unknown', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('does not trust an access error message with an unexpected SQLSTATE', async () => {
    accessRequest.mockResolvedValue(failure('XX000', 'MFA_REQUIRED'));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([4, 5])('accepts an unchanged or incremented revision: %s', async (revision) => {
    const data = { ...saved, revision };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(
      await saveStaffChecklistItem(cookies, { ...change, itemId, expectedRevision: 4 }),
    ).toEqual({ status: 'saved', data });
    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_checklist_item',
      expect.objectContaining({ p_item_id: itemId, p_expected_revision: 4 }),
    );
  });

  it('accepts deactivation with matching returned status', async () => {
    const data = { ...saved, is_active: false, revision: 1 };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(
      await saveStaffChecklistItem(cookies, {
        ...change,
        itemId,
        expectedRevision: 0,
        isActive: false,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'CHECKLIST_ITEM_CHANGE_CONFLICT', 'conflict'],
    ['P0001', 'CHECKLIST_ITEM_SLUG_CONFLICT', 'slug-conflict'],
    ['22023', 'INVALID_CHECKLIST_ITEM_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'CHECKLIST_ITEM_NOT_FOUND', 'checklist-item-not-found'],
    ['22023', 'CHECKLIST_ITEM_REVISION_LIMIT', 'revision-limit'],
  ])('maps the save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'CHECKLIST_ITEM_CHANGE_CONFLICT'],
    ['P0001', 'Unexpected database detail'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error as an uncertain outcome', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    null,
    { ...saved, hospital_id: otherHospitalId },
    { ...saved, slug: 'different-slug' },
    { ...saved, name_bn: 'অন্য জিনিস' },
    { ...saved, name_en: 'Different item' },
    { ...saved, is_active: false },
    { ...saved, revision: 1 },
    { ...saved, revision: '0' },
    { ...saved, extra: true },
  ])('does not report success for a malformed or mismatched creation response', async (data) => {
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    { description_bn: 'অন্য বিবরণ', description_en: 'Bring the original copy' },
    { description_bn: 'মূল কপি সঙ্গে আনুন', description_en: 'Different description' },
    { description_bn: null, description_en: null },
  ])('does not report success when a returned description differs', async (description) => {
    saveRequest.mockResolvedValue({ data: { ...saved, ...description }, error: null });
    expect(
      await saveStaffChecklistItem(cookies, {
        ...change,
        descriptionBn: 'মূল কপি সঙ্গে আনুন',
        descriptionEn: 'Bring the original copy',
      }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it('rejects an update response for another item', async () => {
    saveRequest.mockResolvedValue({
      data: { ...saved, item_id: otherItemId, revision: 1 },
      error: null,
    });
    expect(
      await saveStaffChecklistItem(cookies, { ...change, itemId, expectedRevision: 0 }),
    ).toEqual({ status: 'outcome-unknown' });
  });

  it.each([3, 6, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid update revision: %s',
    async (revision) => {
      saveRequest.mockResolvedValue({ data: { ...saved, revision }, error: null });
      expect(
        await saveStaffChecklistItem(cookies, { ...change, itemId, expectedRevision: 4 }),
      ).toEqual({ status: 'outcome-unknown' });
    },
  );

  it('accepts an unchanged maximum safe revision', async () => {
    const data = { ...saved, revision: Number.MAX_SAFE_INTEGER };
    saveRequest.mockResolvedValue({ data, error: null });
    expect(
      await saveStaffChecklistItem(cookies, {
        ...change,
        itemId,
        expectedRevision: Number.MAX_SAFE_INTEGER,
      }),
    ).toEqual({ status: 'saved', data });
  });

  it('handles client creation failures before attempting a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it('handles authentication request failures before attempting a write', async () => {
    getUser.mockRejectedValue(new Error('Private authentication detail'));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'unavailable' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('handles access request timeouts before attempting a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
    expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry a save after a lost response',
    async (error) => {
      saveRequest.mockRejectedValue(error);
      expect(await saveStaffChecklistItem(cookies, change)).toEqual({ status: 'outcome-unknown' });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
