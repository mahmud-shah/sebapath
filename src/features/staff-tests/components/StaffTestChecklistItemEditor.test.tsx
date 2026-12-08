// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffTestChecklistItemEditorMessages } from '@/shared/i18n/get-staff-test-checklist-item-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffTestChecklistItems } from '../services/fetch-staff-test-checklist-items';
import { fetchStaffTests } from '../services/fetch-staff-tests';
import { sendStaffTestChecklistItemsChange } from '../services/send-staff-test-checklist-items-change';
import type { StaffTest } from '../types/staff-test';
import type {
  StaffTestChecklistItem,
  StaffTestChecklistItemsResult,
  StaffTestChecklistItemsSaveResult,
} from '../types/staff-test-checklist-items';
import { StaffTestChecklistItemEditor } from './StaffTestChecklistItemEditor';
import { StaffTestList } from './StaffTestList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-test-checklist-items', () => ({
  fetchStaffTestChecklistItems: vi.fn(),
}));

vi.mock('../services/send-staff-test-checklist-items-change', () => ({
  sendStaffTestChecklistItemsChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

const loadMock = vi.mocked(fetchStaffTestChecklistItems);
const saveMock = vi.mocked(sendStaffTestChecklistItemsChange);
const testsMock = vi.mocked(fetchStaffTests);

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const cardId = '60000000-0000-4000-8000-000000000001';
const slipId = '60000000-0000-4000-8000-000000000002';
const reportsId = '60000000-0000-4000-8000-000000000003';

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

const items: StaffTestChecklistItem[] = [
  {
    item_id: cardId,
    slug: 'national-id-card',
    name_bn: 'জাতীয় পরিচয়পত্র',
    name_en: 'National ID card',
    is_active: true,
    linked: true,
  },
  {
    item_id: slipId,
    slug: 'payment-slip',
    name_bn: 'টাকা জমার রসিদ',
    name_en: 'Payment slip',
    is_active: false,
    linked: false,
  },
  {
    item_id: reportsId,
    slug: 'previous-reports',
    name_bn: 'আগের রিপোর্ট',
    name_en: 'Previous reports',
    is_active: true,
    linked: false,
  },
];

function loaded(list: StaffTestChecklistItem[] = items): StaffTestChecklistItemsResult {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, test_id: test.test_id, items: list },
  };
}

function saved(itemIds: string[]): StaffTestChecklistItemsSaveResult {
  return {
    status: 'saved',
    data: { hospital_id: hospitalId, test_id: test.test_id, item_ids: itemIds },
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

  return { ...render(<StaffTestChecklistItemEditor {...props} />), props };
}

function messagesNow() {
  return getStaffTestChecklistItemEditorMessages(preferences.locale);
}

function checkbox(name: string) {
  return screen.getByRole('checkbox', { name: new RegExp(`^${name}`) }) as HTMLInputElement;
}

async function ready() {
  await screen.findByRole('button', { name: messagesNow().review });
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: messagesNow().review }));
  await user.click(screen.getByRole('button', { name: messagesNow().confirm }));
}

function manyItems(count: number, linkedCount: number): StaffTestChecklistItem[] {
  return Array.from({ length: count }, (_, index) => ({
    item_id: `70000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    slug: `item-${String(index).padStart(2, '0')}`,
    name_bn: `জিনিস ${index}`,
    name_en: `Item ${String(index).padStart(2, '0')}`,
    is_active: true,
    linked: index < linkedCount,
  }));
}

describe('StaffTestChecklistItemEditor', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    loadMock.mockReset();
    saveMock.mockReset();
    testsMock.mockReset();
    loadMock.mockResolvedValue(loaded());
    saveMock.mockResolvedValue(saved([cardId, reportsId]));
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)(
    'loads and shows every item with its link in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffTestChecklistItemEditorMessages(locale);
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

      const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];

      expect(boxes.map((box) => box.checked)).toEqual([true, false, false]);
      expect(
        boxes.map(
          (box) => within(box.closest('label') as HTMLElement).getAllByText(/./)[0]?.textContent,
        ),
      ).toEqual(items.map((item) => (locale === 'bn' ? item.name_bn : item.name_en)));

      const otherName = screen.getByText(
        locale === 'bn' ? 'National ID card' : 'জাতীয় পরিচয়পত্র',
      );

      expect(otherName.getAttribute('lang')).toBe(locale === 'bn' ? 'en' : 'bn');
      expect(boxes[0]?.closest('label')?.contains(otherName)).toBe(true);
      expect(
        screen.getByText(`${messages.count}: ${number.format(1)}/${number.format(50)}`),
      ).toBeDefined();
    },
  );

  it('labels inactive items', async () => {
    const messages = getStaffTestChecklistItemEditorMessages('en');
    setup();
    await ready();

    expect(
      within(checkbox('Payment slip').closest('label') as HTMLElement).getByText(messages.inactive),
    ).toBeDefined();
    expect(
      within(checkbox('National ID card').closest('label') as HTMLElement).queryByText(
        messages.inactive,
      ),
    ).toBeNull();
  });

  it('adds and removes links and shows both lists before saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    setup();
    await ready();

    await user.click(checkbox('National ID card'));
    await user.click(checkbox('Payment slip'));
    await user.click(checkbox('Previous reports'));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(saveMock).not.toHaveBeenCalled();

    const review = screen.getByText(messages.reviewTitle).parentElement as HTMLElement;
    const [after, removed] = within(review).getAllByRole('list');

    expect(
      within(after as HTMLElement)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([`Payment slip · ${messages.inactive}`, 'Previous reports']);
    expect(
      within(removed as HTMLElement)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['National ID card']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));

    saveMock.mockResolvedValue(saved([slipId, reportsId]));
    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      testId: test.test_id,
      expectedItemIds: [cardId],
      itemIds: [slipId, reportsId],
    });
    expect(await screen.findByText(messages.saved)).toBeDefined();
  });

  it('continues from the links the server saved', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await confirmSave(user);
    await screen.findByText(messages.saved);

    expect(checkbox('National ID card').checked).toBe(true);
    expect(checkbox('Previous reports').checked).toBe(true);

    await user.click(checkbox('National ID card'));
    saveMock.mockResolvedValue(saved([reportsId]));
    await confirmSave(user);

    expect(saveMock).toHaveBeenLastCalledWith({
      hospitalId,
      testId: test.test_id,
      expectedItemIds: [cardId, reportsId],
      itemIds: [reportsId],
    });
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('saves the removal of every link', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    saveMock.mockResolvedValue(saved([]));
    setup();
    await ready();

    await user.click(checkbox('National ID card'));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.noItems)).toBeDefined();

    const review = screen.getByText(messages.reviewTitle).parentElement as HTMLElement;

    expect(
      within(review)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['National ID card']);

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ itemIds: [] }));
  });

  it('does not open a review when nothing changed', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await user.click(checkbox('Previous reports'));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.noChanges)).toBeDefined();
    expect(screen.queryByText(messages.reviewTitle)).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('stops new links at the limit but allows removing one', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    loadMock.mockResolvedValue(loaded(manyItems(51, 50)));
    setup();
    await ready();

    expect(screen.getByText(messages.limitReached)).toBeDefined();
    expect(checkbox('Item 50').disabled).toBe(true);
    expect(checkbox('Item 00').disabled).toBe(false);

    await user.click(checkbox('Item 00'));

    expect(screen.queryByText(messages.limitReached)).toBeNull();
    expect(checkbox('Item 50').disabled).toBe(false);
  });

  it('explains how to add items when the hospital has none', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    loadMock.mockResolvedValue(loaded([]));
    const { props } = setup();

    expect(await screen.findByText(messages.empty)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.close }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('returns from review without losing changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(checkbox('Previous reports').checked).toBe(true);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('disables the checkboxes during review', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(checkbox('Previous reports').matches(':disabled')).toBe(true);
  });

  it('closes without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    const { props } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages.close }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each(['unavailable', 'invalid'] as const)('offers a retry after a %s load', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    loadMock.mockResolvedValueOnce({ status });
    setup();

    expect(await screen.findByText(messages.unavailable)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.retry }));
    await ready();

    expect(loadMock).toHaveBeenCalledTimes(2);
  });

  it('asks for the test list again when the test is missing', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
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
    const messages = getStaffTestChecklistItemEditorMessages('en');
    loadMock.mockResolvedValue({ status });
    const { props } = setup();

    expect(await screen.findByText(messages[status])).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
  });

  it('keeps editing after an unavailable save without retrying', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    saveMock.mockResolvedValue({ status: 'unavailable' });
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await confirmSave(user);

    expect(await screen.findByText(messages.unavailable)).toBeDefined();
    expect(checkbox('Previous reports').checked).toBe(true);
    expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it.each(['invalid', 'conflict', 'outcome-unknown', 'checklist-item-not-found'] as const)(
    'requires the current list after %s',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffTestChecklistItemEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await user.click(checkbox('Previous reports'));
      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
      expect(checkbox('Previous reports').matches(':disabled')).toBe(true);

      fireEvent.submit(checkbox('Previous reports').closest('form') as HTMLFormElement);

      expect(saveMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: messages.reload }));
      await ready();

      expect(loadMock).toHaveBeenCalledTimes(2);
      expect(checkbox('Previous reports').checked).toBe(false);
    },
  );

  it('asks for the test list again after the test disappears during a save', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    saveMock.mockResolvedValue({ status: 'test-not-found' });
    const { props } = setup();
    await ready();

    await user.click(checkbox('Previous reports'));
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
    const messages = getStaffTestChecklistItemEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await confirmSave(user);
    await user.click(await screen.findByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
  });

  it('treats a rejected save as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected failure'));
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    const pending = deferred<StaffTestChecklistItemsSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirm = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve(saved([cardId, reportsId]));
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
  });

  it('ignores a save response after closing', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
    const pending = deferred<StaffTestChecklistItemsSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount } = setup();
    await ready();

    await user.click(checkbox('Previous reports'));
    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve(saved([cardId, reportsId]));
    });

    expect(screen.queryByText(messages.saved)).toBeNull();
  });

  it('cancels loading when closed', () => {
    loadMock.mockReturnValue(new Promise<StaffTestChecklistItemsResult>(() => {}));
    const { unmount } = setup();

    const signal = loadMock.mock.calls[0]?.[2];
    unmount();

    expect(signal?.aborted).toBe(true);
  });

  it('keeps unsaved choices when the language changes', async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await ready();

    await user.click(checkbox('Previous reports'));

    preferences.locale = 'bn';
    rerender(<StaffTestChecklistItemEditor {...props} />);

    expect(checkbox('আগের রিপোর্ট').checked).toBe(true);
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('opens from the test list and returns to it', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestChecklistItemEditorMessages('en');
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
