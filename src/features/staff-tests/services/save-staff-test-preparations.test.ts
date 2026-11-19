import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createStaffServerClient } from '@/shared/lib/supabase/create-staff-server-client';

import { saveStaffTestPreparations } from './save-staff-test-preparations';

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
const stepId = '50000000-0000-4000-8000-000000000001';
const newStepId = '50000000-0000-4000-8000-000000000002';

const change = {
  hospitalId,
  testId,
  expectedPreparations: [
    { preparationId: stepId, instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
  preparations: [
    { instructionBn: 'সকালে আসুন', instructionEn: 'Come in the morning' },
    { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  ],
};

const savedSteps = [
  {
    preparation_id: newStepId,
    instruction_bn: 'সকালে আসুন',
    instruction_en: 'Come in the morning',
  },
  { preparation_id: stepId, instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
];

const saved = { hospital_id: hospitalId, test_id: testId, preparations: savedSteps };

function access(role: 'super-admin' | 'hospital-admin' | 'none', hospitalIds: string[] = []) {
  return {
    data: { user_id: userId, role, hospital_ids: hospitalIds },
    error: null,
  };
}

function failure(code: string, message: string) {
  return { data: null, error: { code, message } };
}

describe('saveStaffTestPreparations', () => {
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
      if (name === 'save_staff_test_preparations') {
        return { abortSignal: saveRequest };
      }
      throw new Error('Unexpected RPC');
    });
  });

  it.each([
    { ...change, testId: 'invalid' },
    { ...change, preparations: [{ instructionBn: 'সকালে আসুন', instructionEn: ' ' }] },
    { ...change, expectedPreparations: undefined },
  ])('rejects invalid input before creating a client', async (input) => {
    expect(await saveStaffTestPreparations(cookies, input)).toEqual({ status: 'invalid' });
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses caller cookies and sends the loaded and new steps in database form', async () => {
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({
      status: 'saved',
      data: saved,
    });

    expect(createClient).toHaveBeenCalledWith(cookies);
    expect(rpc).toHaveBeenNthCalledWith(1, 'get_staff_access');
    expect(rpc).toHaveBeenNthCalledWith(2, 'save_staff_test_preparations', {
      p_hospital_id: hospitalId,
      p_test_id: testId,
      p_expected_preparations: [
        { preparation_id: stepId, instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
      ],
      p_preparations: [
        { instruction_bn: 'সকালে আসুন', instruction_en: 'Come in the morning' },
        { instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
      ],
    });
    expect(accessRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(saveRequest).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('sends trimmed new steps and normalized IDs', async () => {
    await saveStaffTestPreparations(cookies, {
      ...change,
      hospitalId: hospitalId.toUpperCase(),
      expectedPreparations: [
        {
          preparationId: stepId.toUpperCase(),
          instructionBn: 'রাতে খাবার খান',
          instructionEn: 'Eat dinner',
        },
      ],
      preparations: [
        { instructionBn: '  সকালে আসুন  ', instructionEn: ' Come in the morning ' },
        { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
      ],
    });

    expect(rpc).toHaveBeenLastCalledWith(
      'save_staff_test_preparations',
      expect.objectContaining({
        p_hospital_id: hospitalId,
        p_expected_preparations: [
          {
            preparation_id: stepId,
            instruction_bn: 'রাতে খাবার খান',
            instruction_en: 'Eat dinner',
          },
        ],
        p_preparations: [
          { instruction_bn: 'সকালে আসুন', instruction_en: 'Come in the morning' },
          { instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
        ],
      }),
    );
  });

  it('accepts removing every step', async () => {
    const data = { ...saved, preparations: [] };
    saveRequest.mockResolvedValue({ data, error: null });

    expect(await saveStaffTestPreparations(cookies, { ...change, preparations: [] })).toEqual({
      status: 'saved',
      data,
    });
  });

  it('allows an administrator assigned to the hospital', async () => {
    accessRequest.mockResolvedValue(access('hospital-admin', [hospitalId]));
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({
      status: 'saved',
      data: saved,
    });
  });

  it.each([access('none'), access('hospital-admin', [otherHospitalId])])(
    'rejects a caller without hospital authority',
    async (response) => {
      accessRequest.mockResolvedValue(response);
      expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'forbidden' });
      expect(saveRequest).not.toHaveBeenCalled();
    },
  );

  it.each([null, { id: userId, is_anonymous: true }])(
    'rejects a missing or anonymous user',
    async (user) => {
      getUser.mockResolvedValue({ data: { user }, error: null });
      expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'signed-out' });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['AuthSessionMissingError', 'signed-out'],
    ['AuthRetryableFetchError', 'unavailable'],
  ])('handles authentication error %s', async (name, status) => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name } });
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['AUTHENTICATION_REQUIRED', 'signed-out'],
    ['MFA_REQUIRED', 'mfa-required'],
    ['STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
  ])('handles access rejection %s before writing', async (message, status) => {
    accessRequest.mockResolvedValue(failure('42501', message));
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { user_id: otherUserId, role: 'super-admin', hospital_ids: [] },
    { user_id: userId, role: 'super-admin', hospital_ids: [], extra: true },
  ])('rejects malformed or mismatched access data', async (data) => {
    accessRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([
    ['42501', 'AUTHENTICATION_REQUIRED', 'signed-out'],
    ['42501', 'MFA_REQUIRED', 'mfa-required'],
    ['42501', 'STAFF_ACCOUNT_UNAVAILABLE', 'account-unavailable'],
    ['42501', 'HOSPITAL_ACCESS_REQUIRED', 'forbidden'],
    ['P0001', 'TEST_PREPARATIONS_CHANGE_CONFLICT', 'conflict'],
    ['22023', 'INVALID_TEST_PREPARATIONS_CHANGE', 'invalid'],
    ['22023', 'HOSPITAL_NOT_FOUND', 'hospital-not-found'],
    ['22023', 'TEST_NOT_FOUND', 'test-not-found'],
  ])('maps save rejection %s/%s', async (code, message, status) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['XX000', 'TEST_PREPARATIONS_CHANGE_CONFLICT'],
    ['22023', 'TEST_PREPARATIONS_CHANGE_CONFLICT'],
    ['P0001', 'TEST_NOT_FOUND'],
    ['22023', 'INVALID_TEST_CHANGE'],
    ['55000', 'ROLE_LOCK_UNAVAILABLE'],
    ['', 'Network failure'],
  ])('treats an unrecognized save error %s/%s as uncertain', async (code, message) => {
    saveRequest.mockResolvedValue(failure(code, message));
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'outcome-unknown' });
    expect(saveRequest).toHaveBeenCalledTimes(1);
  });

  it.each<{ name: string; data: unknown }>([
    { name: 'another hospital', data: { ...saved, hospital_id: otherHospitalId } },
    { name: 'another test', data: { ...saved, test_id: otherTestId } },
    { name: 'a missing step', data: { ...saved, preparations: savedSteps.slice(0, 1) } },
    { name: 'another order', data: { ...saved, preparations: [...savedSteps].reverse() } },
    {
      name: 'a changed instruction',
      data: { ...saved, preparations: [savedSteps[0], { ...savedSteps[1], instruction_en: 'x' }] },
    },
    { name: 'a caller field', data: { ...saved, user_id: userId } },
    { name: 'no data', data: null },
  ])('rejects a saved response with $name', async ({ data }) => {
    saveRequest.mockResolvedValue({ data, error: null });
    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'outcome-unknown' });
  });

  it('handles client creation failure before a write', async () => {
    createClient.mockImplementation(() => {
      throw new Error('Private configuration detail');
    });

    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'unavailable' });
  });

  it('handles an access timeout before a write', async () => {
    accessRequest.mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));

    expect(await saveStaffTestPreparations(cookies, change)).toEqual({ status: 'unavailable' });
    expect(saveRequest).not.toHaveBeenCalled();
  });

  it.each([new Error('Private network detail'), new DOMException('Timed out', 'TimeoutError')])(
    'does not retry after losing a save response',
    async (error) => {
      saveRequest.mockRejectedValue(error);

      expect(await saveStaffTestPreparations(cookies, change)).toEqual({
        status: 'outcome-unknown',
      });
      expect(saveRequest).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(2);
    },
  );
});
