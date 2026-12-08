// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffTestAliasEditorMessages } from '@/shared/i18n/get-staff-test-alias-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffTestAliases } from '../services/fetch-staff-test-aliases';
import { fetchStaffTests } from '../services/fetch-staff-tests';
import { sendStaffTestAliasesChange } from '../services/send-staff-test-aliases-change';
import type { StaffTest } from '../types/staff-test';
import type {
  StaffTestAlias,
  StaffTestAliasesResult,
  StaffTestAliasesSaveResult,
} from '../types/staff-test-aliases';
import { StaffTestAliasEditor } from './StaffTestAliasEditor';
import { StaffTestList } from './StaffTestList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/fetch-staff-test-aliases', () => ({
  fetchStaffTestAliases: vi.fn(),
}));

vi.mock('../services/send-staff-test-aliases-change', () => ({
  sendStaffTestAliasesChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-tests', () => ({
  fetchStaffTests: vi.fn(),
}));

const loadMock = vi.mocked(fetchStaffTestAliases);
const saveMock = vi.mocked(sendStaffTestAliasesChange);
const testsMock = vi.mocked(fetchStaffTests);

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const banglaId = '50000000-0000-4000-8000-000000000001';
const englishId = '50000000-0000-4000-8000-000000000002';

const test: StaffTest = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  payment_room_id: null,
  slug: 'cbc',
  name_bn: 'সিবিসি পরীক্ষা',
  name_en: 'CBC Test',
  explanation_bn: 'রক্তের নমুনা নেওয়া হয়।',
  explanation_en: 'A blood sample is taken.',
  operating_hours_bn: null,
  operating_hours_en: null,
  sample_collection_hours_bn: null,
  sample_collection_hours_en: null,
  report_delivery_bn: null,
  report_delivery_en: null,
  fasting_required: null,
  token_required: null,
  appointment_required: null,
  cost_type: null,
  cost_amount: null,
  price_source: null,
  price_verified_at: null,
  is_active: true,
  revision: 2,
};

const aliases: StaffTestAlias[] = [
  { alias_id: banglaId, alias: 'সিবিসি', language: 'bn' },
  { alias_id: englishId, alias: 'cbc', language: 'en' },
];

const expectedAliases = [
  { aliasId: banglaId, alias: 'সিবিসি', language: 'bn' },
  { aliasId: englishId, alias: 'cbc', language: 'en' },
];

function loaded(list: StaffTestAlias[] = aliases): StaffTestAliasesResult {
  return {
    status: 'resolved',
    data: { user_id: userId, hospital_id: hospitalId, test_id: test.test_id, aliases: list },
  };
}

function saved(list: StaffTestAlias[]): StaffTestAliasesSaveResult {
  return {
    status: 'saved',
    data: { hospital_id: hospitalId, test_id: test.test_id, aliases: list },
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

  return { ...render(<StaffTestAliasEditor {...props} />), props };
}

function messagesNow() {
  return getStaffTestAliasEditorMessages(preferences.locale);
}

function nameLabel(position: number) {
  return `${messagesNow().name} ${new Intl.NumberFormat(preferences.locale).format(position)}`;
}

function nameBox(position: number) {
  return screen.getByRole('textbox', { name: nameLabel(position) });
}

function languageBox(position: number) {
  return screen.getByRole('combobox', {
    name: `${messagesNow().language}, ${nameLabel(position)}`,
  });
}

async function ready() {
  await screen.findByRole('button', { name: messagesNow().review });
}

async function fill(user: ReturnType<typeof userEvent.setup>, position: number, value: string) {
  await user.click(nameBox(position));
  await user.paste(value);
}

async function addName(user: ReturnType<typeof userEvent.setup>, value: string) {
  await user.click(screen.getByRole('button', { name: messagesNow().add }));
  await user.paste(value);
}

describe('StaffTestAliasEditor', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    loadMock.mockReset();
    saveMock.mockReset();
    testsMock.mockReset();
    loadMock.mockResolvedValue(loaded());
    saveMock.mockResolvedValue(saved(aliases));
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('loads and shows the current names in %s', async (locale) => {
    preferences.locale = locale;
    const messages = getStaffTestAliasEditorMessages(locale);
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
    expect(nameBox(1)).toHaveProperty('value', 'সিবিসি');
    expect(languageBox(1)).toHaveProperty('value', 'bn');
    expect(nameBox(2)).toHaveProperty('value', 'cbc');
    expect(languageBox(2)).toHaveProperty('value', 'en');
    expect(
      screen.getByText(`${messages.count}: ${number.format(2)}/${number.format(20)}`),
    ).toBeDefined();
    expect(
      within(languageBox(1))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([messages.bn, messages.en, messages.banglish]);
  });

  it('adds, changes and removes names and lists removals before saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    setup();
    await ready();

    await user.clear(nameBox(2));
    await fill(user, 2, 'CBC');
    await addName(user, ' rokter cbc ');

    expect(document.activeElement).toBe(nameBox(3));

    await user.selectOptions(languageBox(3), 'banglish');
    await user.click(screen.getByRole('button', { name: `${messages.remove}: ${nameLabel(1)}` }));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(saveMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));

    const lists = screen.getAllByRole('list');

    expect(
      within(lists[0] as HTMLElement)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([`CBC · ${messages.en}`, `rokter cbc · ${messages.banglish}`]);
    expect(screen.getByText(messages.removed)).toBeDefined();
    expect(within(lists[1] as HTMLElement).getByRole('listitem').textContent).toBe(
      `সিবিসি · ${messages.bn}`,
    );

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      testId: test.test_id,
      expectedAliases,
      aliases: [
        { alias: 'CBC', language: 'en' },
        { alias: 'rokter cbc', language: 'banglish' },
      ],
    });
    expect(await screen.findByText(messages.saved)).toBeDefined();
  });

  it('continues from the list the server saved', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    const afterSave: StaffTestAlias[] = [
      { alias_id: englishId, alias: 'CBC', language: 'en' },
      {
        alias_id: '50000000-0000-4000-8000-000000000003',
        alias: 'rokter cbc',
        language: 'banglish',
      },
    ];
    saveMock.mockResolvedValueOnce(saved(afterSave));
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: `${messages.remove}: ${nameLabel(1)}` }));
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));
    await screen.findByText(messages.saved);

    expect(nameBox(1)).toHaveProperty('value', 'CBC');
    expect(nameBox(2)).toHaveProperty('value', 'rokter cbc');
    expect(languageBox(2)).toHaveProperty('value', 'banglish');

    await user.click(screen.getByRole('button', { name: `${messages.remove}: ${nameLabel(2)}` }));
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        expectedAliases: afterSave.map((item) => ({
          aliasId: item.alias_id,
          alias: item.alias,
          language: item.language,
        })),
        aliases: [{ alias: 'CBC', language: 'en' }],
      }),
    );
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('saves the removal of every name', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    saveMock.mockResolvedValue(saved([]));
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: `${messages.remove}: ${nameLabel(1)}` }));
    await user.click(screen.getByRole('button', { name: `${messages.remove}: ${nameLabel(1)}` }));

    expect(screen.getByText(messages.empty)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.noNames)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledWith(expect.objectContaining({ aliases: [] }));
    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(screen.getByText(messages.empty)).toBeDefined();
  });

  it('stops adding names at the limit', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    loadMock.mockResolvedValue(loaded([]));
    setup();
    await ready();

    const add = screen.getByRole('button', { name: messages.add });

    for (let count = 0; count < 20; count += 1) {
      fireEvent.click(add);
    }

    expect(screen.getAllByRole('textbox')).toHaveLength(20);
    expect(add.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(messages.limitReached)).toBeDefined();

    fireEvent.click(add);

    expect(screen.getAllByRole('textbox')).toHaveLength(20);

    await user.click(screen.getByRole('button', { name: `${messages.remove}: ${nameLabel(20)}` }));

    expect(add.hasAttribute('disabled')).toBe(false);
  });

  it.each([
    { name: 'a blank name', value: '   ', error: 'fieldError' },
    { name: 'a name over 240 characters', value: 'অ'.repeat(241), error: 'fieldError' },
    { name: 'a repeated name', value: ' CBC ', error: 'duplicateError' },
  ] as const)('marks $name and focuses it', async ({ value, error }) => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    setup();
    await ready();

    await addName(user, value);
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(screen.getByText(messages[error])).toBeDefined();
    expect(nameBox(3).getAttribute('aria-invalid')).toBe('true');
    expect(nameBox(1).getAttribute('aria-invalid')).toBeNull();
    expect(document.activeElement).toBe(nameBox(3));
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('accepts 240 characters', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    setup();
    await ready();

    await addName(user, 'অ'.repeat(240));
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByRole('button', { name: messages.confirm })).toBeDefined();
  });

  it('does not open a review when nothing changed', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    setup();
    await ready();

    await user.selectOptions(languageBox(1), 'en');
    await user.selectOptions(languageBox(1), 'bn');
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.noChanges)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('treats a language change as a change', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    setup();
    await ready();

    await user.selectOptions(languageBox(2), 'banglish');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledWith(
      expect.objectContaining({
        aliases: [
          { alias: 'সিবিসি', language: 'bn' },
          { alias: 'cbc', language: 'banglish' },
        ],
      }),
    );
  });

  it('returns from review without losing changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    setup();
    await ready();

    await addName(user, 'blood count');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(nameBox(3)).toHaveProperty('value', 'blood count');
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('closes without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    const { props } = setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages.close }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each(['unavailable', 'invalid'] as const)('offers a retry after a %s load', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    loadMock.mockResolvedValueOnce({ status });
    setup();

    expect(await screen.findByText(messages.unavailable)).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.retry }));
    await ready();

    expect(loadMock).toHaveBeenCalledTimes(2);
  });

  it('handles a rejected load as unavailable', async () => {
    const messages = getStaffTestAliasEditorMessages('en');
    loadMock.mockRejectedValueOnce(new Error('Network failure'));
    setup();

    expect(await screen.findByText(messages.unavailable)).toBeDefined();
  });

  it('asks for the test list again when the test is missing', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    loadMock.mockResolvedValue({ status: 'test-not-found' });
    const { props } = setup();

    expect(await screen.findByText(messages['test-not-found'])).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.reloadTests }));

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
    const messages = getStaffTestAliasEditorMessages('en');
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
      const messages = getStaffTestAliasEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await addName(user, 'blood count');
      await user.click(screen.getByRole('button', { name: messages.review }));
      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(nameBox(3)).toHaveProperty('value', 'blood count');
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['conflict', 'outcome-unknown'] as const)(
    'requires the current list after %s',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffTestAliasEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await addName(user, 'blood count');
      await user.click(screen.getByRole('button', { name: messages.review }));
      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      fireEvent.submit(
        screen.getByRole('textbox', { name: nameLabel(1) }).closest('form') as HTMLFormElement,
      );

      expect(saveMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: messages.reload }));
      await ready();

      expect(loadMock).toHaveBeenCalledTimes(2);
      expect(screen.queryByDisplayValue('blood count')).toBeNull();
    },
  );

  it('asks for the test list again after the test disappears during a save', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    saveMock.mockResolvedValue({ status: 'test-not-found' });
    const { props } = setup();
    await ready();

    await addName(user, 'blood count');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));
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
    const messages = getStaffTestAliasEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();
    await ready();

    await addName(user, 'blood count');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));
    await user.click(await screen.findByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
  });

  it('treats a rejected save as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected failure'));
    setup();
    await ready();

    await addName(user, 'blood count');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    const pending = deferred<StaffTestAliasesSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await addName(user, 'blood count');
    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirm = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(confirm.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve(saved(aliases));
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
  });

  it('cancels loading when closed and ignores a late save', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
    const pending = deferred<StaffTestAliasesSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount } = setup();
    await ready();

    const signal = loadMock.mock.calls[0]?.[2];

    await addName(user, 'blood count');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));
    unmount();

    await act(async () => {
      pending.resolve(saved(aliases));
    });

    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('keeps unsaved names when the language changes', async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await ready();

    await addName(user, 'blood count');

    preferences.locale = 'bn';
    rerender(<StaffTestAliasEditor {...props} />);

    expect(screen.getByDisplayValue('blood count')).toBeDefined();
    expect(
      screen.getByRole('button', { name: getStaffTestAliasEditorMessages('bn').review }),
    ).toBeDefined();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('opens from the test list and returns to it', async () => {
    const user = userEvent.setup();
    const messages = getStaffTestAliasEditorMessages('en');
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
    expect(screen.queryByRole('button', { name: /^Add test$/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.close }));

    expect(screen.getByText(test.name_en, { selector: 'p' })).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('waits for the loaded list before accepting a review', async () => {
    loadMock.mockReturnValue(new Promise<StaffTestAliasesResult>(() => {}));
    setup();

    await waitFor(() => {
      expect(screen.getByText(getStaffTestAliasEditorMessages('en').loading)).toBeDefined();
    });

    expect(
      screen.queryByRole('button', { name: getStaffTestAliasEditorMessages('en').review }),
    ).toBeNull();
  });
});
