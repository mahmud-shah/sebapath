// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendStaffDeletion } from '@/features/staff-deletion/services/send-staff-deletion';
import { getStaffChecklistItemEditorMessages } from '@/shared/i18n/get-staff-checklist-item-editor-messages';
import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffChecklistItems } from '../services/fetch-staff-checklist-items';
import { sendStaffChecklistItemChange } from '../services/send-staff-checklist-item-change';
import type { StaffChecklistItem } from '../types/staff-checklist-item';
import type { StaffChecklistItemSaveResult } from '../types/staff-checklist-item-save-result';
import { StaffChecklistItemEditor } from './StaffChecklistItemEditor';
import { StaffChecklistItemList } from './StaffChecklistItemList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('@/features/staff-deletion/services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

vi.mock('../services/send-staff-checklist-item-change', () => ({
  sendStaffChecklistItemChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-checklist-items', () => ({
  fetchStaffChecklistItems: vi.fn(),
}));

const saveMock = vi.mocked(sendStaffChecklistItemChange);
const fetchMock = vi.mocked(fetchStaffChecklistItems);

const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const createdItemId = 'b9000000-0000-4000-8000-000000000001';

const item: StaffChecklistItem = {
  item_id: '20000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  slug: 'national-id-card',
  name_bn: 'জাতীয় পরিচয়পত্র',
  name_en: 'National ID card',
  description_bn: null,
  description_en: null,
  is_active: true,
  revision: 3,
};

function setup(initial: StaffChecklistItem | null = item) {
  const props = {
    userId,
    hospitalId,
    canDelete: false,
    item: initial,
    onCancel: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return {
    ...render(<StaffChecklistItemEditor {...props} />),
    props,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  const messages = getStaffChecklistItemEditorMessages(preferences.locale);

  await user.click(screen.getByRole('button', { name: messages.review }));
  await user.click(screen.getByRole('button', { name: messages.confirm }));
}

describe('StaffChecklistItemEditor', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    preferences.locale = 'en';
    saveMock.mockReset();
    fetchMock.mockReset();

    saveMock.mockResolvedValue({
      status: 'saved',
      data: item,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)(
    'requires confirmation before saving an existing item in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffChecklistItemEditorMessages(locale);
      const user = userEvent.setup();
      const { props } = setup();

      expect(screen.getByRole('heading', { name: messages.edit })).toBeDefined();

      await user.click(screen.getByRole('button', { name: messages.review }));

      expect(saveMock).not.toHaveBeenCalled();
      expect(screen.getByText(messages.reviewTitle)).toBeDefined();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.confirm }));

      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages.saved)).toBeDefined();
      expect(saveMock).toHaveBeenCalledExactlyOnceWith({
        hospitalId,
        itemId: item.item_id,
        slug: item.slug,
        nameBn: item.name_bn,
        nameEn: item.name_en,
        descriptionBn: null,
        descriptionEn: null,
        isActive: true,
        expectedRevision: 3,
      });

      expect(props.onReload).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(item.item_id);
    },
  );

  it('creates an inactive item with normalized names and explicit null identity and revision', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const { props } = setup(null);

    await user.click(screen.getByRole('textbox', { name: messages.slug }));
    await user.paste('previous-reports');
    await user.click(screen.getByRole('textbox', { name: messages.nameBn }));
    await user.paste('আগের রিপোর্ট');
    await user.click(screen.getByRole('textbox', { name: messages.nameEn }));
    await user.paste('  Previous reports  ');
    await user.click(screen.getByRole('checkbox', { name: messages.active }));

    saveMock.mockResolvedValue({
      status: 'saved',
      data: {
        ...item,
        item_id: createdItemId,
        slug: 'previous-reports',
        name_bn: 'আগের রিপোর্ট',
        name_en: 'Previous reports',
        description_bn: null,
        description_en: null,
        is_active: false,
        revision: 0,
      },
    });

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText('Previous reports', { selector: 'dd' })).toBeDefined();
    expect(screen.getByText(messages.inactiveValue, { selector: 'dd' })).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      itemId: null,
      slug: 'previous-reports',
      nameBn: 'আগের রিপোর্ট',
      nameEn: 'Previous reports',
      descriptionBn: null,
      descriptionEn: null,
      isActive: false,
      expectedRevision: null,
    });

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(createdItemId);
  });

  it('saves a description given in both languages and shows it in the review', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    setup();

    await user.click(screen.getByRole('textbox', { name: messages.descriptionBn }));
    await user.paste('মূল কপি সঙ্গে আনুন');
    await user.click(screen.getByRole('textbox', { name: messages.descriptionEn }));
    await user.paste('Bring the original copy');
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText('মূল কপি সঙ্গে আনুন', { selector: 'dd' })).toBeDefined();
    expect(screen.getByText('Bring the original copy', { selector: 'dd' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        descriptionBn: 'মূল কপি সঙ্গে আনুন',
        descriptionEn: 'Bring the original copy',
      }),
    );
  });

  it('shows an existing description and saves cleared descriptions as null', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    setup({
      ...item,
      description_bn: 'মূল কপি সঙ্গে আনুন',
      description_en: 'Bring the original copy',
    });

    const bangla = screen.getByRole('textbox', { name: messages.descriptionBn });
    const english = screen.getByRole('textbox', { name: messages.descriptionEn });

    expect((bangla as HTMLTextAreaElement).value).toBe('মূল কপি সঙ্গে আনুন');
    expect((english as HTMLTextAreaElement).value).toBe('Bring the original copy');

    await user.clear(bangla);
    await user.clear(english);
    await user.click(english);
    await user.paste('  \n ');
    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getAllByText(messages.notProvided, { selector: 'dd' })).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ descriptionBn: null, descriptionEn: null }),
    );
  });

  it.each([
    { filled: 'descriptionBn', missing: 'descriptionEn', value: 'মূল কপি সঙ্গে আনুন' },
    { filled: 'descriptionEn', missing: 'descriptionBn', value: 'Bring the original copy' },
  ] as const)(
    'marks the empty $missing when only one description is given',
    async ({ filled, missing, value }) => {
      const user = userEvent.setup();
      const messages = getStaffChecklistItemEditorMessages('en');
      setup();

      await user.click(screen.getByRole('textbox', { name: messages[filled] }));
      await user.paste(value);
      await user.click(screen.getByRole('button', { name: messages.review }));

      const missingField = screen.getByRole('textbox', { name: messages[missing] });

      expect(screen.getByText(messages.invalid)).toBeDefined();
      expect(screen.getByText(messages.descriptionError)).toBeDefined();
      expect(missingField.getAttribute('aria-invalid')).toBe('true');
      expect(
        screen.getByRole('textbox', { name: messages[filled] }).getAttribute('aria-invalid'),
      ).toBeNull();
      expect(document.activeElement).toBe(missingField);
      expect(saveMock).not.toHaveBeenCalled();
    },
  );

  it('rejects blank fields and focuses the first invalid input', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    setup(null);

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages.invalid)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();

    for (const label of [messages.slug, messages.nameBn, messages.nameEn]) {
      expect(screen.getByRole('textbox', { name: label }).getAttribute('aria-invalid')).toBe(
        'true',
      );
    }

    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: messages.slug }));
  });

  it('allows returning from review without losing changes or sending a request', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    setup();

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste('Updated ID card');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(screen.getByDisplayValue('Updated ID card')).toBeDefined();
    expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const pending = deferred<StaffChecklistItemSaveResult>();

    saveMock.mockReturnValue(pending.promise);
    setup();

    await user.click(screen.getByRole('button', { name: messages.review }));

    const confirmButton = screen.getByRole('button', { name: messages.confirm });

    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(confirmButton.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText(messages.saving)).toBeDefined();

    await act(async () => {
      pending.resolve({ status: 'saved', data: item });
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('false');
  });

  it.each(['invalid', 'slug-conflict', 'unavailable'] as const)(
    'preserves entered values after %s without automatically retrying',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffChecklistItemEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();

      const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
      await user.clear(nameInput);
      await user.click(nameInput);
      await user.paste('Edited National ID card');

      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.getByDisplayValue('Edited National ID card')).toBeDefined();
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['conflict', 'outcome-unknown', 'checklist-item-not-found', 'revision-limit'] as const)(
    'requires reloading after %s before another save',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffChecklistItemEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      const { props } = setup();

      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
      expect(screen.queryByRole('button', { name: messages.cancel })).toBeNull();

      fireEvent.submit(screen.getByRole('form'));

      expect(saveMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(item.item_id);
      expect(props.onCheckState).not.toHaveBeenCalled();
    },
  );

  it.each([
    'signed-out',
    'mfa-required',
    'account-unavailable',
    'forbidden',
    'hospital-not-found',
  ] as const)('requires an account check after %s', async (status) => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    saveMock.mockResolvedValue({ status });
    const { props } = setup();

    await confirmSave(user);

    expect(await screen.findByText(messages[status])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

    fireEvent.submit(screen.getByRole('form'));

    expect(saveMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('does not submit an item belonging to another hospital', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const { props } = setup({
      ...item,
      hospital_id: otherHospitalId,
    });

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText(messages['hospital-not-found'])).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.checkAccess }));

    expect(props.onCheckState).toHaveBeenCalledTimes(1);
  });

  it('treats an unexpected request rejection as an uncertain outcome', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected request failure'));
    setup();

    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a save response after unmounting', async () => {
    const user = userEvent.setup();
    const pending = deferred<StaffChecklistItemSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount, props } = setup();

    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve({ status: 'saved', data: item });
    });

    expect(screen.queryByRole('form')).toBeNull();
    expect(props.onReload).not.toHaveBeenCalled();
    expect(props.onCheckState).not.toHaveBeenCalled();
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it('preserves unsaved values when the language changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const { rerender, props } = setup();

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste('Unsaved National ID card');

    preferences.locale = 'bn';
    rerender(<StaffChecklistItemEditor {...props} />);

    expect(
      screen.getByRole('heading', {
        name: getStaffChecklistItemEditorMessages('bn').edit,
      }),
    ).toBeDefined();
    expect(screen.getByDisplayValue('Unsaved National ID card')).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('resets the editor when the signed-in account changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const { rerender, props } = setup();

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste('Previous account draft');
    await user.click(screen.getByRole('button', { name: messages.review }));

    rerender(<StaffChecklistItemEditor {...props} userId="98000000-0000-4000-8000-000000000002" />);

    expect(screen.queryByDisplayValue('Previous account draft')).toBeNull();
    expect(screen.getByDisplayValue(item.name_en)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('shows the saved item after loading the current list', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const listed: StaffChecklistItem[] = ['First', 'Second', 'Third'].map((name, index) => ({
      ...item,
      item_id: `b4000000-0000-4000-8000-00000000000${index}`,
      slug: `item-${index}`,
      name_en: `${name} item`,
    }));
    const [first, target, third] = listed as [
      StaffChecklistItem,
      StaffChecklistItem,
      StaffChecklistItem,
    ];
    const saved = { ...target, is_active: false, revision: target.revision + 1 };

    fetchMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, items: listed },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          items: [first, saved, third],
        },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: saved });

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', { name: `${messages.edit}: ${target.name_en}` }),
    );
    await user.click(screen.getByRole('checkbox', { name: messages.active }));
    await confirmSave(user);
    await screen.findByText(messages.saved);

    expect(scrollIntoView).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.reload }));

    const editButton = await screen.findByRole('button', {
      name: `${messages.edit}: ${target.name_en}`,
    });

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(editButton.closest('li'));
    expect(document.activeElement).toBe(editButton);
  });

  it('uses the freshly loaded revision when editing again after a save', async () => {
    const user = userEvent.setup();
    const messages = getStaffChecklistItemEditorMessages('en');
    const updatedItem: StaffChecklistItem = {
      ...item,
      name_en: 'Updated ID card',
      description_bn: null,
      description_en: null,
      revision: 4,
    };

    fetchMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          items: [item],
        },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          items: [updatedItem],
        },
      });

    saveMock.mockResolvedValue({
      status: 'saved',
      data: updatedItem,
    });

    render(
      <StaffChecklistItemList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: `${messages.edit}: ${item.name_en}`,
      }),
    );

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste(updatedItem.name_en);
    await confirmSave(user);

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        itemId: item.item_id,
        expectedRevision: 3,
        nameEn: updatedItem.name_en,
        descriptionBn: null,
        descriptionEn: null,
      }),
    );

    await user.click(screen.getByRole('button', { name: messages.reload }));

    await user.click(
      await screen.findByRole('button', {
        name: `${messages.edit}: ${updatedItem.name_en}`,
      }),
    );

    await confirmSave(user);

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(saveMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        itemId: item.item_id,
        expectedRevision: 4,
      }),
    );
  });

  it('offers deletion only to a super admin editing a saved item to bring', async () => {
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffChecklistItemEditorMessages(preferences.locale).review;
    const saved = setup();

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();

    saved.rerender(<StaffChecklistItemEditor {...saved.props} canDelete />);
    expect(await screen.findByRole('button', { name: deletion.delete })).toBeTruthy();

    cleanup();
    const created = setup(null);
    created.rerender(<StaffChecklistItemEditor {...created.props} canDelete />);

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();
  });

  it('locks the form while deleting the item to bring and reloads the list afterwards', async () => {
    vi.mocked(sendStaffDeletion).mockResolvedValue({ status: 'deleted' });
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffChecklistItemEditorMessages(preferences.locale).review;
    const user = userEvent.setup();
    const { container, rerender, props } = setup();

    rerender(<StaffChecklistItemEditor {...props} canDelete />);
    await user.click(await screen.findByRole('button', { name: deletion.delete }));

    const fields = container.querySelector('fieldset');
    expect(fields?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: review })).toBeNull();

    await user.click(screen.getByRole('button', { name: deletion.cancel }));
    expect(fields?.disabled).toBe(false);
    expect(screen.getByRole('button', { name: review })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: deletion.delete }));
    await user.click(screen.getByRole('button', { name: deletion.confirm }));

    expect(vi.mocked(sendStaffDeletion)).toHaveBeenCalledExactlyOnceWith('checklist-item', {
      hospitalId: hospitalId,
      recordId: item.item_id,
      expectedRevision: item.revision,
    });
    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([true, false])(
    'passes the delete permission %s from the item to bring list to its editor',
    async (canDelete) => {
      const user = userEvent.setup();
      const messages = getStaffChecklistItemEditorMessages('en');
      const deletion = getStaffDeletionMessages('en');

      fetchMock.mockResolvedValue({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, items: [item] },
      });

      render(
        <StaffChecklistItemList
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: `${messages.edit}: ${item.name_en}` }),
      );
      await screen.findByRole('button', { name: messages.review });

      expect(screen.queryByRole('button', { name: deletion.delete }) !== null).toBe(canDelete);
    },
  );
});
