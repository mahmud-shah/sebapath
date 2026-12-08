// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffTestPreparationEditorMessages } from '@/shared/i18n/get-staff-test-preparation-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffTestPreparations } from '../services/fetch-staff-test-preparations';
import { fetchStaffTests } from '../services/fetch-staff-tests';
import { sendStaffTestPreparationsChange } from '../services/send-staff-test-preparations-change';
import type { StaffTest } from '../types/staff-test';
import type {
  StaffTestPreparation,
  StaffTestPreparationsResult,
  StaffTestPreparationsSaveResult,
} from '../types/staff-test-preparations';
import { StaffTestList } from './StaffTestList';
import { StaffTestPreparationEditor } from './StaffTestPreparationEditor';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-test-preparations', () => ({
  fetchStaffTestPreparations: vi.fn(),
}));

vi.mock('../services/send-staff-test-preparations-change', () => ({
  sendStaffTestPreparationsChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

const loadMock = vi.mocked(fetchStaffTestPreparations);
const saveMock = vi.mocked(sendStaffTestPreparationsChange);
const testsMock = vi.mocked(fetchStaffTests);

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const firstId = '50000000-0000-4000-8000-000000000001';
const secondId = '50000000-0000-4000-8000-000000000002';

const test: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  payment_room_id: null,
  slug: 'glucose',
  name_bn: 'গ্লুকোজ পরীক্ষা',
  name_en: 'Glucose Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: true,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  is_active: true,
  revision: 2,
};

const steps: StaffTestPreparation[] = [
  { preparation_id: firstId, instruction_bn: 'রাতে খাবার খান', instruction_en: 'Eat dinner' },
  { preparation_id: secondId, instruction_bn: 'সকালে আসুন', instruction_en: 'Come in the morning' },
];

const expectedPreparations = [
  { preparationId: firstId, instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
  { preparationId: secondId, instructionBn: 'সকালে আসুন', instructionEn: 'Come in the morning' },
];

function loaded(list: StaffTestPreparation[] = steps): StaffTestPreparationsResult {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, test_id: test.test_id, preparations: list },
  };
}

function saved(list: StaffTestPreparation[]): StaffTestPreparationsSaveResult {
  return {
    status: 'saved',
    data: { hospital_id: hospitalId, test_id: test.test_id, preparations: list },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function setup() {
  const props = {
    userId,
    hospitalId,
    test,
    onClose: vi.fn(),
    onReloadTests: vi.fn(),
    onCheckState: vi.fn(),
  };

  return { ...render(<StaffTestPreparationEditor {...props} />), props };
}

function messagesNow() {
  return getStaffTestPreparationEditorMessages(preferences.locale);
}

function stepLabel(position: number) {
  return `${messagesNow().step} ${new Intl.NumberFormat(preferences.locale).format(position)}`;
}

function box(field: 'instructionBn' | 'instructionEn', position: number) {
  return screen.getByRole('textbox', {
    name: `${messagesNow()[field]}, ${stepLabel(position)}`,
  });
}

function control(action: 'moveUp' | 'moveDown' | 'remove', position: number) {
  return screen.getByRole('button', { name: `${messagesNow()[action]}: ${stepLabel(position)}` });
}

async function ready() {
  await screen.findByRole('button', { name: messagesNow().review });
}

async function addStep(user: ReturnType<typeof userEvent.setup>, bn: string, en: string) {
  await user.click(screen.getByRole('button', { name: messagesNow().add }));
  const position = screen.getAllByRole('textbox').length / 2;

  if (bn) {
    await user.click(box('instructionBn', position));
    await user.paste(bn);
  }

  if (en) {
    await user.click(box('instructionEn', position));
    await user.paste(en);
  }
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: messagesNow().review }));
  await user.click(screen.getByRole('button', { name: messagesNow().confirm }));
}

describe('StaffTestPreparationEditor', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    loadMock.mockReset();
    saveMock.mockReset();
    testsMock.mockReset();
    loadMock.mockResolvedValue(loaded());
    saveMock.mockResolvedValue(saved(steps));
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('loads and shows the current steps in %s', async (locale) => {
    preferences.locale = locale;
    const messages = getStaffTestPreparationEditorMessages(locale);
    const number = new Intl.NumberFormat(locale);
    setup();

    expect(screen.getByText(messages.loading)).toBeDefined();

    await ready();

    expect(loadMock).toHaveBeenCalledExactlyOnceWith(
      userId,
      { hospitalId, testId: test.test_id },
      expect.any(AbortSignal),
    );
    expect(
      screen.getByRole('heading', {
        name: `${messages.heading}: ${locale === 'bn' ? test.name_bn : test.name_en}`,
      }),
    ).toBeDefined();
    expect(box('instructionBn', 1)).toHaveProperty('value', 'রাতে খাবার খান');
    expect(box('instructionEn', 1)).toHaveProperty('value', 'Eat dinner');
    expect(box('instructionBn', 2)).toHaveProperty('value', 'সকালে আসুন');
    expect(box('instructionBn', 1).getAttribute('lang')).toBe('bn');
    expect(box('instructionEn', 1).getAttribute('lang')).toBe('en');
    expect(
      screen.getByText(`${messages.count}: ${number.format(2)}/${number.format(20)}`),
    ).toBeDefined();
  });

  it('disables moves past either end', async () => {
    setup();
    await ready();

    expect(control('moveUp', 1).hasAttribute('disabled')).toBe(true);
    expect(control('moveDown', 1).hasAttribute('disabled')).toBe(false);
    expect(control('moveUp', 2).hasAttribute('disabled')).toBe(false);
    expect(control('moveDown', 2).hasAttribute('disabled')).toBe(true);
  });

  it('moves a step and keeps focus on it', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await user.click(control('moveDown', 1));

    expect(box('instructionEn', 1)).toHaveProperty('value', 'Come in the morning');
    expect(box('instructionEn', 2)).toHaveProperty('value', 'Eat dinner');
    expect(document.activeElement).toBe(control('moveUp', 2));

    await user.click(control('moveUp', 2));

    expect(box('instructionEn', 1)).toHaveProperty('value', 'Eat dinner');
    expect(document.activeElement).toBe(control('moveDown', 1));
  });

  it('adds, edits, moves and removes steps and shows both lists before saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    setup();
    await ready();

    await user.clear(box('instructionEn', 2));
    await user.click(box('instructionEn', 2));
    await user.paste('Come before 9 am');
    await user.click(screen.getByRole('button', { name: messages.add }));

    expect(document.activeElement).toBe(box('instructionBn', 3));

    await user.paste(' রাত ১০টার পর কিছু খাবেন না ');
    await user.click(box('instructionEn', 3));
    await user.paste('Do not eat after 10 pm');
    await user.click(control('moveUp', 3));
    await user.click(control('remove', 1));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(saveMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));

    const [current, next] = screen.getAllByRole('list');

    expect(
      within(current as HTMLElement)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['রাতে খাবার খানEat dinner', 'সকালে আসুনCome in the morning']);
    expect(
      within(next as HTMLElement)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['রাত ১০টার পর কিছু খাবেন নাDo not eat after 10 pm', 'সকালে আসুনCome before 9 am']);

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      testId: test.test_id,
      expectedPreparations,
      preparations: [
        { instructionBn: 'রাত ১০টার পর কিছু খাবেন না', instructionEn: 'Do not eat after 10 pm' },
        { instructionBn: 'সকালে আসুন', instructionEn: 'Come before 9 am' },
      ],
    });
    expect(await screen.findByText(messages.saved)).toBeDefined();
  });

  it('treats reordering alone as a change', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await user.click(control('moveDown', 1));
    await confirmSave(user);

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        preparations: [
          { instructionBn: 'সকালে আসুন', instructionEn: 'Come in the morning' },
          { instructionBn: 'রাতে খাবার খান', instructionEn: 'Eat dinner' },
        ],
      }),
    );
  });

  it('continues from the steps the server saved', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    const afterSave: StaffTestPreparation[] = [
      {
        preparation_id: '50000000-0000-4000-8000-000000000003',
        instruction_bn: 'সকালে আসুন',
        instruction_en: 'Come early',
      },
    ];
    saveMock.mockResolvedValueOnce(saved(afterSave));
    setup();
    await ready();

    await user.click(control('remove', 1));
    await user.clear(box('instructionEn', 1));
    await user.click(box('instructionEn', 1));
    await user.paste('  Come early  ');
    await confirmSave(user);
    await screen.findByText(messages.saved);

    expect(screen.getAllByRole('textbox')).toHaveLength(2);
    expect(box('instructionEn', 1)).toHaveProperty('value', 'Come early');

    await user.click(control('remove', 1));
    await confirmSave(user);

    expect(saveMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        expectedPreparations: [
          {
            preparationId: '50000000-0000-4000-8000-000000000003',
            instructionBn: 'সকালে আসুন',
            instructionEn: 'Come early',
          },
        ],
        preparations: [],
      }),
    );
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('treats an English-only edit as a change', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    setup();
    await ready();

    await user.click(box('instructionEn', 1));
    await user.paste(' tonight');
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByRole('button', { name: messages.confirm })).toBeDefined();
    expect(screen.queryByText(messages.noChanges)).toBeNull();
  });

  it('saves the removal of every step', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    saveMock.mockResolvedValue(saved([]));
    setup();
    await ready();

    await user.click(control('remove', 1));
    await user.click(control('remove', 1));

    expect(screen.getByText(messages.empty)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.noSteps)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ preparations: [] }));
    expect(await screen.findByText(messages.saved)).toBeDefined();
  });

  it('stops adding steps at the limit', () => {
    const messages = getStaffTestPreparationEditorMessages('en');
    loadMock.mockResolvedValue(loaded([]));
    setup();

    return ready().then(() => {
      const add = screen.getByRole('button', { name: messages.add });

      for (let count = 0; count < 20; count += 1) {
        fireEvent.click(add);
      }

      expect(screen.getAllByRole('textbox')).toHaveLength(40);
      expect(add.hasAttribute('disabled')).toBe(true);
      expect(screen.getByText(messages.limitReached)).toBeDefined();
    });
  });

  it.each([
    { name: 'a missing Bangla instruction', bn: '', en: 'Rest', invalid: 'instructionBn' },
    {
      name: 'a missing English instruction',
      bn: 'বিশ্রাম নিন',
      en: '   ',
      invalid: 'instructionEn',
    },
    {
      name: 'an instruction over 1500 characters',
      bn: 'অ'.repeat(1501),
      en: 'x',
      invalid: 'instructionBn',
    },
  ] as const)('marks $name and focuses it', async ({ bn, en, invalid }) => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    const valid = invalid === 'instructionBn' ? 'instructionEn' : 'instructionBn';
    setup();
    await ready();

    await addStep(user, bn, en);
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(box(invalid, 3).getAttribute('aria-invalid')).toBe('true');
    expect(box(valid, 3).getAttribute('aria-invalid')).toBeNull();
    expect(box('instructionBn', 1).getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(box(invalid, 3));
    expect(screen.getByText(messages.fieldError)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('accepts 1500 characters', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    setup();
    await ready();

    await addStep(user, 'অ'.repeat(1500), 'x'.repeat(1500));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByRole('button', { name: messages.confirm })).toBeDefined();
  });

  it('does not open a review when nothing changed', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    setup();
    await ready();

    await user.click(control('moveDown', 1));
    await user.click(control('moveUp', 2));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.noChanges)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('returns from review without losing changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    setup();
    await ready();

    await addStep(user, 'বিশ্রাম নিন', 'Rest');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(box('instructionEn', 3)).toHaveProperty('value', 'Rest');
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('closes without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    const { props } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages.close }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each(['unavailable', 'invalid'] as const)('offers a retry after a %s load', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    loadMock.mockResolvedValueOnce({ status });
    setup();

    expect(await screen.findByText(messages.unavailable)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.retry }));
    await ready();

    expect(loadMock).toHaveBeenCalledTimes(2);
  });

  it('asks for the test list again when the test is missing', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    loadMock.mockResolvedValue({ status: 'test-not-found' });
    const { props } = setup();

    await user.click(await screen.findByRole('button', { name: messages.reloadTests }));

    expect(props.onReloadTests).toHaveBeenCalledTimes(1);
  });

  it.each([
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('asks for an account check after a %s load', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    loadMock.mockResolvedValue({ status });
    const { props } = setup();

    expect(await screen.findByText(messages[status])).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
  });

  it.each(['invalid', 'unavailable'] as const)(
    'keeps editing after a %s save without retrying',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffTestPreparationEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await addStep(user, 'বিশ্রাম নিন', 'Rest');
      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(box('instructionEn', 3)).toHaveProperty('value', 'Rest');
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['conflict', 'outcome-unknown'] as const)(
    'requires the current list after %s',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffTestPreparationEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await addStep(user, 'বিশ্রাম নিন', 'Rest');
      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      fireEvent.submit(box('instructionBn', 1).closest('form') as HTMLFormElement);

      expect(saveMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: messages.reload }));
      await ready();

      expect(loadMock).toHaveBeenCalledTimes(2);
      expect(screen.queryByDisplayValue('Rest')).toBeNull();
    },
  );

  it('asks for the test list again after the test disappears during a save', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    saveMock.mockResolvedValue({ status: 'test-not-found' });
    const { props } = setup();
    await ready();

    await addStep(user, 'বিশ্রাম নিন', 'Rest');
    await confirmSave(user);
    await user.click(await screen.findByRole('button', { name: messages.reloadTests }));

    expect(props.onReloadTests).toHaveBeenCalledTimes(1);
  });

  it.each([
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('asks for an account check after a %s save', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await addStep(user, 'বিশ্রাম নিন', 'Rest');
    await confirmSave(user);
    await user.click(await screen.findByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
  });

  it('treats a rejected save as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected failure'));
    setup();
    await ready();

    await addStep(user, 'বিশ্রাম নিন', 'Rest');
    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    const pending = deferred<StaffTestPreparationsSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await addStep(user, 'বিশ্রাম নিন', 'Rest');
    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirm = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve(saved(steps));
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
  });

  it('cancels loading when closed', () => {
    loadMock.mockReturnValue(new Promise<StaffTestPreparationsResult>(() => {}));
    const { unmount } = setup();

    const signal = loadMock.mock.calls[0]?.[2];
    unmount();

    expect(signal?.aborted).toBe(true);
  });

  it('keeps unsaved steps when the language changes', async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await ready();

    await addStep(user, 'বিশ্রাম নিন', 'Rest');

    preferences.locale = 'bn';
    rerender(<StaffTestPreparationEditor {...props} />);

    expect(screen.getByDisplayValue('Rest')).toBeDefined();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('opens from the test list and returns to it', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestPreparationEditorMessages('en');
    testsMock.mockResolvedValue({
      status: 'resolved',
      data: { user_id: userId, hospital_id: hospitalId, tests: [test] },
    });

    render(
      <StaffTestList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: `${messages.open}: ${test.name_en}` }),
    );
    await ready();

    expect(screen.queryByText(test.name_en, { selector: 'p' })).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.close }));

    expect(screen.getByText(test.name_en, { selector: 'p' })).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });
});
