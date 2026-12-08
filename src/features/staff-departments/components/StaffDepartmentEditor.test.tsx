// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendStaffDeletion } from '@/features/staff-deletion/services/send-staff-deletion';
import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import { getStaffDepartmentEditorMessages } from '@/shared/i18n/get-staff-department-editor-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffDepartments } from '../services/fetch-staff-departments';
import { sendStaffDepartmentChange } from '../services/send-staff-department-change';
import type { StaffDepartment } from '../types/staff-department';
import type { StaffDepartmentSaveResult } from '../types/staff-department-save-result';
import { StaffDepartmentEditor } from './StaffDepartmentEditor';
import { StaffDepartmentList } from './StaffDepartmentList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('@/features/staff-deletion/services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

vi.mock('../services/send-staff-department-change', () => ({
  sendStaffDepartmentChange: vi.fn(),
}));

vi.mock('../services/fetch-staff-departments', () => ({
  fetchStaffDepartments: vi.fn(),
}));

const saveMock = vi.mocked(sendStaffDepartmentChange);
const fetchMock = vi.mocked(fetchStaffDepartments);

const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';
const otherHospitalId = '10000000-0000-4000-8000-000000000002';
const createdDepartmentId = 'b9000000-0000-4000-8000-000000000001';

const department: StaffDepartment = {
  department_id: '20000000-0000-4000-8000-000000000001',
  hospital_id: hospitalId,
  slug: 'pathology',
  name_bn: 'প্যাথলজি',
  name_en: 'Pathology',
  is_active: true,
  revision: 3,
};

function setup(initial: StaffDepartment | null = department) {
  const props = {
    userId,
    hospitalId,
    canDelete: false,
    department: initial,
    onCancel: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return {
    ...render(<StaffDepartmentEditor {...props} />),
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
  const messages = getStaffDepartmentEditorMessages(preferences.locale);

  await user.click(screen.getByRole('button', { name: messages.review }));
  await user.click(screen.getByRole('button', { name: messages.confirm }));
}

describe('StaffDepartmentEditor', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    preferences.locale = 'en';
    saveMock.mockReset();
    fetchMock.mockReset();

    saveMock.mockResolvedValue({
      status: 'saved',
      data: department,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)(
    'requires confirmation before saving an existing department in %s',
    async (locale) => {
      preferences.locale = locale;
      const messages = getStaffDepartmentEditorMessages(locale);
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
        departmentId: department.department_id,
        slug: department.slug,
        nameBn: department.name_bn,
        nameEn: department.name_en,
        isActive: true,
        expectedRevision: 3,
      });

      expect(props.onReload).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(department.department_id);
    },
  );

  it('creates an inactive department with normalized names and explicit null identity and revision', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const { props } = setup(null);

    await user.click(screen.getByRole('textbox', { name: messages.slug }));
    await user.paste('clinical-pathology');
    await user.click(screen.getByRole('textbox', { name: messages.nameBn }));
    await user.paste('ক্লিনিক্যাল প্যাথলজি');
    await user.click(screen.getByRole('textbox', { name: messages.nameEn }));
    await user.paste('  Clinical Pathology  ');
    await user.click(screen.getByRole('checkbox', { name: messages.active }));

    saveMock.mockResolvedValue({
      status: 'saved',
      data: {
        ...department,
        department_id: createdDepartmentId,
        slug: 'clinical-pathology',
        name_bn: 'ক্লিনিক্যাল প্যাথলজি',
        name_en: 'Clinical Pathology',
        is_active: false,
        revision: 0,
      },
    });

    await user.click(screen.getByRole('button', { name: messages.review }));

    expect(screen.getByText('Clinical Pathology', { selector: 'dd' })).toBeDefined();
    expect(screen.getByText(messages.inactiveValue, { selector: 'dd' })).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId,
      departmentId: null,
      slug: 'clinical-pathology',
      nameBn: 'ক্লিনিক্যাল প্যাথলজি',
      nameEn: 'Clinical Pathology',
      isActive: false,
      expectedRevision: null,
    });

    await user.click(screen.getByRole('button', { name: messages.reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(createdDepartmentId);
  });

  it('rejects blank fields and focuses the first invalid input', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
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
    const messages = getStaffDepartmentEditorMessages('en');
    setup();

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste('Updated Pathology');
    await user.click(screen.getByRole('button', { name: messages.review }));
    await user.click(screen.getByRole('button', { name: messages.back }));

    expect(screen.getByDisplayValue('Updated Pathology')).toBeDefined();
    expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('cancels editing without saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const { props } = setup();

    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const pending = deferred<StaffDepartmentSaveResult>();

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
      pending.resolve({ status: 'saved', data: department });
    });

    expect(screen.getByText(messages.saved)).toBeDefined();
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('false');
  });

  it.each(['invalid', 'slug-conflict', 'unavailable'] as const)(
    'preserves entered values after %s without automatically retrying',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffDepartmentEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      setup();

      const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
      await user.clear(nameInput);
      await user.click(nameInput);
      await user.paste('Edited Pathology');

      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.getByDisplayValue('Edited Pathology')).toBeDefined();
      expect(screen.getByRole('button', { name: messages.review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['conflict', 'outcome-unknown', 'department-not-found', 'revision-limit'] as const)(
    'requires reloading after %s before another save',
    async (status) => {
      const user = userEvent.setup();
      const messages = getStaffDepartmentEditorMessages('en');
      saveMock.mockResolvedValue({ status });
      const { props } = setup();

      await confirmSave(user);

      expect(await screen.findByText(messages[status])).toBeDefined();
      expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
      expect(screen.queryByRole('button', { name: messages.cancel })).toBeNull();

      fireEvent.submit(screen.getByRole('form'));

      expect(saveMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: messages.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(department.department_id);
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
    const messages = getStaffDepartmentEditorMessages('en');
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

  it('does not submit a department belonging to another hospital', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const { props } = setup({
      ...department,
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
    const messages = getStaffDepartmentEditorMessages('en');
    saveMock.mockRejectedValue(new Error('Unexpected request failure'));
    setup();

    await confirmSave(user);

    expect(await screen.findByText(messages['outcome-unknown'])).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.review })).toBeNull();
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a save response after unmounting', async () => {
    const user = userEvent.setup();
    const pending = deferred<StaffDepartmentSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount, props } = setup();

    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve({ status: 'saved', data: department });
    });

    expect(screen.queryByRole('form')).toBeNull();
    expect(props.onReload).not.toHaveBeenCalled();
    expect(props.onCheckState).not.toHaveBeenCalled();
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it('preserves unsaved values when the language changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const { rerender, props } = setup();

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste('Unsaved Pathology');

    preferences.locale = 'bn';
    rerender(<StaffDepartmentEditor {...props} />);

    expect(
      screen.getByRole('heading', {
        name: getStaffDepartmentEditorMessages('bn').edit,
      }),
    ).toBeDefined();
    expect(screen.getByDisplayValue('Unsaved Pathology')).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('resets the editor when the signed-in account changes', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const { rerender, props } = setup();

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste('Previous account draft');
    await user.click(screen.getByRole('button', { name: messages.review }));

    rerender(<StaffDepartmentEditor {...props} userId="98000000-0000-4000-8000-000000000002" />);

    expect(screen.queryByDisplayValue('Previous account draft')).toBeNull();
    expect(screen.getByDisplayValue(department.name_en)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('shows the saved department after loading the current list', async () => {
    const user = userEvent.setup();
    const messages = getStaffDepartmentEditorMessages('en');
    const listed: StaffDepartment[] = ['First', 'Second', 'Third'].map((name, index) => ({
      ...department,
      department_id: `b1000000-0000-4000-8000-00000000000${index}`,
      slug: `department-${index}`,
      name_en: `${name} department`,
    }));
    const [first, target, third] = listed as [StaffDepartment, StaffDepartment, StaffDepartment];
    const saved = { ...target, is_active: false, revision: target.revision + 1 };

    fetchMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, departments: listed },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          departments: [first, saved, third],
        },
      });
    saveMock.mockResolvedValue({ status: 'saved', data: saved });

    render(
      <StaffDepartmentList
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
    const messages = getStaffDepartmentEditorMessages('en');
    const updatedDepartment: StaffDepartment = {
      ...department,
      name_en: 'Updated Pathology',
      revision: 4,
    };

    fetchMock
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          departments: [department],
        },
      })
      .mockResolvedValueOnce({
        status: 'resolved',
        data: {
          user_id: userId,
          hospital_id: hospitalId,
          departments: [updatedDepartment],
        },
      });

    saveMock.mockResolvedValue({
      status: 'saved',
      data: updatedDepartment,
    });

    render(
      <StaffDepartmentList
        canDelete={false}
        userId={userId}
        hospitalId={hospitalId}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(
      await screen.findByRole('button', {
        name: `${messages.edit}: ${department.name_en}`,
      }),
    );

    const nameInput = screen.getByRole('textbox', { name: messages.nameEn });
    await user.clear(nameInput);
    await user.click(nameInput);
    await user.paste(updatedDepartment.name_en);
    await confirmSave(user);

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(saveMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        departmentId: department.department_id,
        expectedRevision: 3,
        nameEn: updatedDepartment.name_en,
      }),
    );

    await user.click(screen.getByRole('button', { name: messages.reload }));

    await user.click(
      await screen.findByRole('button', {
        name: `${messages.edit}: ${updatedDepartment.name_en}`,
      }),
    );

    await confirmSave(user);

    expect(await screen.findByText(messages.saved)).toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(saveMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        departmentId: department.department_id,
        expectedRevision: 4,
      }),
    );
  });

  it('offers deletion only to a super admin editing a saved department', async () => {
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffDepartmentEditorMessages(preferences.locale).review;
    const saved = setup();

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();

    saved.rerender(<StaffDepartmentEditor {...saved.props} canDelete />);
    expect(await screen.findByRole('button', { name: deletion.delete })).toBeTruthy();

    cleanup();
    const created = setup(null);
    created.rerender(<StaffDepartmentEditor {...created.props} canDelete />);

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();
  });

  it('locks the form while deleting the department and reloads the list afterwards', async () => {
    vi.mocked(sendStaffDeletion).mockResolvedValue({ status: 'deleted' });
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffDepartmentEditorMessages(preferences.locale).review;
    const user = userEvent.setup();
    const { container, rerender, props } = setup();

    rerender(<StaffDepartmentEditor {...props} canDelete />);
    await user.click(await screen.findByRole('button', { name: deletion.delete }));

    const fields = container.querySelector('fieldset');
    expect(fields?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: review })).toBeNull();

    await user.click(screen.getByRole('button', { name: deletion.cancel }));
    expect(fields?.disabled).toBe(false);
    expect(screen.getByRole('button', { name: review })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: deletion.delete }));
    await user.click(screen.getByRole('button', { name: deletion.confirm }));

    expect(vi.mocked(sendStaffDeletion)).toHaveBeenCalledExactlyOnceWith('department', {
      hospitalId: hospitalId,
      recordId: department.department_id,
      expectedRevision: department.revision,
    });
    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([true, false])(
    'passes the delete permission %s from the department list to its editor',
    async (canDelete) => {
      const user = userEvent.setup();
      const messages = getStaffDepartmentEditorMessages('en');
      const deletion = getStaffDeletionMessages('en');

      fetchMock.mockResolvedValue({
        status: 'resolved',
        data: { user_id: userId, hospital_id: hospitalId, departments: [department] },
      });

      render(
        <StaffDepartmentList
          canDelete={canDelete}
          userId={userId}
          hospitalId={hospitalId}
          onCheckState={vi.fn()}
        />,
      );

      await user.click(
        await screen.findByRole('button', { name: `${messages.edit}: ${department.name_en}` }),
      );
      await screen.findByRole('button', { name: messages.review });

      expect(screen.queryByRole('button', { name: deletion.delete }) !== null).toBe(canDelete);
    },
  );
});
