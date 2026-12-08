// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendStaffDeletion } from '@/features/staff-deletion/services/send-staff-deletion';
import { getStaffDeletionMessages } from '@/shared/i18n/get-staff-deletion-messages';
import { getStaffHospitalEditorMessages } from '@/shared/i18n/get-staff-hospital-editor-messages';
import { getStaffHospitalsMessages } from '@/shared/i18n/get-staff-hospitals-messages';
import type { Locale } from '@/shared/i18n/types';

import { fetchStaffHospital } from '../services/fetch-staff-hospital';
import { fetchStaffHospitals } from '../services/fetch-staff-hospitals';
import { sendStaffHospitalChange } from '../services/send-staff-hospital-change';
import type {
  StaffHospitalRecord,
  StaffHospitalRecordResult,
  StaffHospitalSaveResult,
} from '../types/staff-hospital-record';
import type { StaffHospitalsResult } from '../types/staff-hospitals-result';
import { StaffHospitalEditor } from './StaffHospitalEditor';
import { StaffHospitalList } from './StaffHospitalList';

const preferences = vi.hoisted(() => ({
  locale: 'en' as Locale,
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('@/features/staff-deletion/services/send-staff-deletion', () => ({
  sendStaffDeletion: vi.fn(),
}));

vi.mock('../services/fetch-staff-hospital', () => ({
  fetchStaffHospital: vi.fn(),
}));

vi.mock('../services/fetch-staff-hospitals', () => ({
  fetchStaffHospitals: vi.fn(),
}));

vi.mock('../services/send-staff-hospital-change', () => ({
  sendStaffHospitalChange: vi.fn(),
}));

const detailsMock = vi.mocked(fetchStaffHospital);
const listMock = vi.mocked(fetchStaffHospitals);
const saveMock = vi.mocked(sendStaffHospitalChange);
const scrollIntoView = vi.fn();

const userId = '98000000-0000-4000-8000-000000000001';
const hospitalId = '10000000-0000-4000-8000-000000000001';

const hospital: StaffHospitalRecord = {
  hospital_id: hospitalId,
  slug: 'sylhet-osmani',
  name_bn: 'সিলেট ওসমানী',
  name_en: 'Sylhet Osmani',
  helpline: '16263',
  helpline_verified_at: '2026-01-15T00:00:00+00:00',
  map_latitude: null,
  map_longitude: null,
  map_target_type: null,
  map_verified_at: null,
  is_demo: true,
  is_active: true,
  revision: 3,
};

const unchangedChange = {
  hospitalId,
  slug: 'sylhet-osmani',
  nameBn: 'সিলেট ওসমানী',
  nameEn: 'Sylhet Osmani',
  helpline: '16263',
  helplineVerified: false,
  mapLatitude: null,
  mapLongitude: null,
  mapTargetType: null,
  mapVerifiedAt: null,
  isDemo: true,
  isActive: true,
  expectedRevision: 3,
};

function details(record: StaffHospitalRecord = hospital): StaffHospitalRecordResult {
  return { status: 'resolved', data: { user_id: userId, hospital: record } };
}

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

function setup(id: string | null = hospitalId) {
  const props = {
    userId,
    hospitalId: id,
    canDelete: false,
    onCancel: vi.fn(),
    onReload: vi.fn(),
    onCheckState: vi.fn(),
  };

  return { ...render(<StaffHospitalEditor {...props} />), props };
}

function messages() {
  return getStaffHospitalEditorMessages(preferences.locale);
}

async function ready() {
  await screen.findByRole('button', { name: messages().review });
}

function textbox(name: string) {
  return screen.getByRole('textbox', { name });
}

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, value: string) {
  await user.click(textbox(name));
  await user.paste(value);
}

async function replace(user: ReturnType<typeof userEvent.setup>, name: string, value: string) {
  await user.clear(textbox(name));
  await fill(user, name, value);
}

async function confirmSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: messages().review }));
  await user.click(screen.getByRole('button', { name: messages().confirm }));
}

describe('StaffHospitalEditor', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    preferences.locale = 'en';
    detailsMock.mockReset();
    listMock.mockReset();
    saveMock.mockReset();

    detailsMock.mockResolvedValue(details());
    saveMock.mockResolvedValue({ status: 'saved', data: hospital });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)(
    'loads the current details and confirms an unchanged save in %s',
    async (locale) => {
      preferences.locale = locale;
      const text = getStaffHospitalEditorMessages(locale);
      const user = userEvent.setup();
      const { props } = setup();

      expect(screen.getByText(text.loading)).toBeDefined();
      await ready();

      expect(detailsMock).toHaveBeenCalledExactlyOnceWith(
        userId,
        { hospitalId },
        expect.any(AbortSignal),
      );
      expect(screen.getByRole('heading', { name: text.edit })).toBeDefined();

      await user.click(screen.getByRole('button', { name: text.review }));

      expect(saveMock).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: text.confirm }));

      await user.click(screen.getByRole('button', { name: text.confirm }));

      expect(await screen.findByText(text.saved)).toBeDefined();
      expect(saveMock).toHaveBeenCalledExactlyOnceWith(unchangedChange);

      await user.click(screen.getByRole('button', { name: text.reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(hospitalId);
    },
  );

  it('creates a hidden demo hospital by default without loading details', async () => {
    const user = userEvent.setup();
    const created = { ...hospital, hospital_id: '10000000-0000-4000-8000-000000000009' };
    saveMock.mockResolvedValue({ status: 'saved', data: created });
    const { props } = setup(null);

    expect(screen.getByRole('heading', { name: messages().create })).toBeDefined();
    expect(screen.getByRole('checkbox', { name: messages().demo })).toHaveProperty('checked', true);
    expect(screen.getByRole('checkbox', { name: messages().active })).toHaveProperty(
      'checked',
      false,
    );

    await fill(user, messages().slug, 'sylhet-osmani');
    await fill(user, messages().nameBn, 'সিলেট ওসমানী');
    await fill(user, messages().nameEn, '  Sylhet Osmani  ');
    await confirmSave(user);

    expect(await screen.findByText(messages().saved)).toBeDefined();
    expect(detailsMock).not.toHaveBeenCalled();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      hospitalId: null,
      slug: 'sylhet-osmani',
      nameBn: 'সিলেট ওসমানী',
      nameEn: 'Sylhet Osmani',
      helpline: null,
      helplineVerified: false,
      mapLatitude: null,
      mapLongitude: null,
      mapTargetType: null,
      mapVerifiedAt: null,
      isDemo: true,
      isActive: false,
      expectedRevision: null,
    });

    await user.click(screen.getByRole('button', { name: messages().reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(created.hospital_id);
  });

  it('saves a verified helpline, a verified map and real visible data', async () => {
    const user = userEvent.setup();
    setup(null);

    await fill(user, messages().slug, 'sylhet-osmani');
    await fill(user, messages().nameBn, 'সিলেট ওসমানী');
    await fill(user, messages().nameEn, 'Sylhet Osmani');
    await fill(user, messages().helpline, '১৬২৬৩');
    await user.click(screen.getByRole('checkbox', { name: messages().helplineConfirm }));
    await fill(user, messages().mapLatitude, '24.900345');
    await fill(user, messages().mapLongitude, '91.865234');
    await user.selectOptions(
      screen.getByRole('combobox', { name: messages().mapTargetType }),
      'entrance',
    );
    await user.click(screen.getByRole('checkbox', { name: messages().mapConfirm }));
    await user.click(screen.getByRole('checkbox', { name: messages().demo }));
    await user.click(screen.getByRole('checkbox', { name: messages().active }));

    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getAllByText(messages().verifiedNow, { selector: 'dd' })).toHaveLength(2);
    expect(screen.getByText(messages().realValue, { selector: 'dd' })).toBeDefined();
    expect(screen.getByText(messages().activeValue, { selector: 'dd' })).toBeDefined();
    expect(screen.getByText('24.900345, 91.865234 · Entrance')).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        helpline: '16263',
        helplineVerified: true,
        mapLatitude: 24.900345,
        mapLongitude: 91.865234,
        mapTargetType: 'entrance',
        mapVerifiedAt: expect.any(String),
        isDemo: false,
        isActive: true,
      }),
    );
  }, 15_000);

  it('rejects blank required fields and focuses the first invalid input', async () => {
    const user = userEvent.setup();
    setup(null);

    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getByText(messages().invalid)).toBeDefined();
    expect(screen.queryByRole('button', { name: messages().confirm })).toBeNull();
    expect(document.activeElement).toBe(textbox(messages().slug));

    for (const label of [messages().slug, messages().nameBn, messages().nameEn]) {
      expect(textbox(label).getAttribute('aria-invalid')).toBe('true');
    }

    expect(saveMock).not.toHaveBeenCalled();
  });

  it('requires confirming a changed helpline before review', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await replace(user, messages().helpline, '09610');
    await user.click(screen.getByRole('button', { name: messages().review }));

    const confirmBox = screen.getByRole('checkbox', { name: messages().helplineConfirm });

    expect(screen.getByText(messages().helplineConfirmError)).toBeDefined();
    expect(confirmBox.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(confirmBox);
    expect(screen.queryByRole('button', { name: messages().confirm })).toBeNull();

    await user.click(confirmBox);
    await confirmSave(user);

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      ...unchangedChange,
      helpline: '09610',
      helplineVerified: true,
    });
  });

  it('shows the stored helpline date for an unchanged helpline', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getByText('Jan 15, 2026', { selector: 'dd' })).toBeDefined();
  });

  it('shows the stored helpline date until the number changes', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    const box = screen.getByRole('checkbox', { name: messages().helplineConfirm });
    const stored = `${messages().helplineVerifiedAt}: Jan 15, 2026. ${messages().keepVerificationHint}`;

    expect(box).toHaveProperty('checked', false);
    expect(document.getElementById(box.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      stored,
    );

    await replace(user, messages().helpline, '09610');

    expect(screen.queryByText(stored)).toBeNull();
    expect(screen.getByText(messages().helplineConfirmHint)).toBeDefined();

    await replace(user, messages().helpline, '১৬২৬৩');

    expect(screen.getByText(stored)).toBeDefined();
  });

  it('shows the stored map date until the location changes', async () => {
    const user = userEvent.setup();
    detailsMock.mockResolvedValue(
      details({
        ...hospital,
        map_latitude: 24.9,
        map_longitude: 91.8,
        map_target_type: 'hospital',
        map_verified_at: '2026-03-10T00:00:00+00:00',
      }),
    );
    setup();
    await ready();

    const stored = `${messages().mapVerifiedAt}: Mar 10, 2026. ${messages().keepVerificationHint}`;

    expect(screen.getByText(stored)).toBeDefined();

    await user.click(screen.getByRole('checkbox', { name: messages().mapConfirm }));

    expect(screen.getByText(stored)).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getByText(messages().verifiedNow, { selector: 'dd' })).toBeDefined();

    await user.click(screen.getByRole('button', { name: messages().back }));
    await user.click(screen.getByRole('checkbox', { name: messages().mapConfirm }));
    await replace(user, messages().mapLatitude, '24.91');

    expect(screen.queryByText(stored)).toBeNull();
    expect(screen.getByText(messages().mapConfirmHint)).toBeDefined();
  });

  it('asks for confirmation on a new hospital without showing a stored date', () => {
    setup(null);

    expect(screen.getByText(messages().helplineConfirmHint)).toBeDefined();
    expect(screen.getByText(messages().mapConfirmHint)).toBeDefined();
    expect(screen.queryByText(new RegExp(messages().keepVerificationHint))).toBeNull();
  });

  it('shows a fresh date when an unchanged helpline is verified again', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await user.click(screen.getByRole('checkbox', { name: messages().helplineConfirm }));
    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getByText(messages().verifiedNow, { selector: 'dd' })).toBeDefined();
    expect(screen.queryByText('Jan 15, 2026', { selector: 'dd' })).toBeNull();

    await user.click(screen.getByRole('button', { name: messages().confirm }));

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      ...unchangedChange,
      helplineVerified: true,
    });
  });

  it('keeps the stored date for an unchanged map location', async () => {
    const user = userEvent.setup();
    detailsMock.mockResolvedValue(
      details({
        ...hospital,
        map_latitude: 24.9,
        map_longitude: 91.8,
        map_target_type: 'hospital',
        map_verified_at: '2026-03-10T00:00:00+00:00',
      }),
    );
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getByText('Mar 10, 2026', { selector: 'dd' })).toBeDefined();
    expect(screen.queryByText(messages().verifiedNow, { selector: 'dd' })).toBeNull();
  });

  it('removes a helpline without asking for confirmation', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await user.clear(textbox(messages().helpline));
    await confirmSave(user);

    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      ...unchangedChange,
      helpline: null,
    });
  });

  it('rejects a helpline patients could not call', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await replace(user, messages().helpline, 'call the office');
    await user.click(screen.getByRole('checkbox', { name: messages().helplineConfirm }));
    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(textbox(messages().helpline).getAttribute('aria-invalid')).toBe('true');
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('requires on-site confirmation for a new map location', async () => {
    const user = userEvent.setup();
    setup();
    await ready();

    await fill(user, messages().mapLatitude, '24.9');
    await fill(user, messages().mapLongitude, '91.8');
    await user.selectOptions(
      screen.getByRole('combobox', { name: messages().mapTargetType }),
      'hospital',
    );
    await user.click(screen.getByRole('button', { name: messages().review }));

    expect(screen.getByText(messages().mapConfirmError)).toBeDefined();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'asks for an account check when loading fails with %s',
    async (status) => {
      const user = userEvent.setup();
      detailsMock.mockResolvedValue({ status });
      const { props } = setup();

      expect(await screen.findByText(messages().loadFailed)).toBeDefined();
      await user.click(screen.getByRole('button', { name: messages().checkAccess }));

      expect(props.onCheckState).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('form')).toBeNull();
    },
  );

  it('offers the current list when the hospital no longer exists', async () => {
    const user = userEvent.setup();
    detailsMock.mockResolvedValue({ status: 'hospital-not-found' });
    const { props } = setup();

    await user.click(await screen.findByRole('button', { name: messages().reload }));

    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([
    ['unavailable', () => detailsMock.mockResolvedValueOnce({ status: 'unavailable' })],
    ['a rejection', () => detailsMock.mockRejectedValueOnce(new Error('Network detail'))],
  ])('retries loading only on request after %s', async (_label, arrange) => {
    const user = userEvent.setup();
    arrange();
    const { props } = setup();

    await user.click(await screen.findByRole('button', { name: messages().retryLoad }));
    await ready();

    expect(detailsMock).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: messages().cancel }));

    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending load when closed', () => {
    detailsMock.mockReturnValue(new Promise<StaffHospitalRecordResult>(() => {}));
    const { unmount } = setup();

    unmount();

    expect(detailsMock.mock.calls[0]?.[2]?.aborted).toBe(true);
  });

  it('prevents duplicate submissions while saving', async () => {
    const user = userEvent.setup();
    const pending = deferred<StaffHospitalSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    setup();
    await ready();

    await user.click(screen.getByRole('button', { name: messages().review }));

    const confirmButton = screen.getByRole('button', { name: messages().confirm });

    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('form').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText(messages().saving)).toBeDefined();

    await act(async () => {
      pending.resolve({ status: 'saved', data: hospital });
    });

    expect(screen.getByText(messages().saved)).toBeDefined();
  });

  it.each(['invalid', 'slug-conflict', 'unavailable'] as const)(
    'keeps entered values after %s without retrying',
    async (status) => {
      const user = userEvent.setup();
      saveMock.mockResolvedValue({ status });
      setup();
      await ready();

      await replace(user, messages().nameEn, 'Edited Hospital');
      await confirmSave(user);

      expect(await screen.findByText(messages()[status])).toBeDefined();
      expect(screen.getByDisplayValue('Edited Hospital')).toBeDefined();
      expect(screen.getByRole('button', { name: messages().review })).toBeDefined();
      expect(saveMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['conflict', 'outcome-unknown', 'hospital-not-found', 'revision-limit'] as const)(
    'requires reloading after %s',
    async (status) => {
      const user = userEvent.setup();
      saveMock.mockResolvedValue({ status });
      const { props } = setup();
      await ready();

      await confirmSave(user);

      expect(await screen.findByText(messages()[status])).toBeDefined();
      expect(screen.queryByRole('button', { name: messages().review })).toBeNull();

      fireEvent.submit(screen.getByRole('form'));

      expect(saveMock).toHaveBeenCalledTimes(1);

      await user.click(screen.getByRole('button', { name: messages().reload }));

      expect(props.onReload).toHaveBeenCalledExactlyOnceWith(hospitalId);
      expect(props.onCheckState).not.toHaveBeenCalled();
    },
  );

  it.each(['signed-out', 'mfa-required', 'account-unavailable', 'forbidden'] as const)(
    'requires an account check after %s',
    async (status) => {
      const user = userEvent.setup();
      saveMock.mockResolvedValue({ status });
      const { props } = setup();
      await ready();

      await confirmSave(user);

      expect(await screen.findByText(messages()[status])).toBeDefined();

      await user.click(screen.getByRole('button', { name: messages().checkAccess }));

      expect(props.onCheckState).toHaveBeenCalledTimes(1);
      expect(props.onReload).not.toHaveBeenCalled();
    },
  );

  it('treats a rejected save request as an uncertain outcome', async () => {
    const user = userEvent.setup();
    saveMock.mockRejectedValue(new Error('Unexpected failure'));
    setup();
    await ready();

    await confirmSave(user);

    expect(await screen.findByText(messages()['outcome-unknown'])).toBeDefined();
  });

  it('ignores a save response after unmounting', async () => {
    const user = userEvent.setup();
    const pending = deferred<StaffHospitalSaveResult>();
    saveMock.mockReturnValue(pending.promise);
    const { unmount, props } = setup();
    await ready();

    await confirmSave(user);
    unmount();

    await act(async () => {
      pending.resolve({ status: 'saved', data: hospital });
    });

    expect(props.onReload).not.toHaveBeenCalled();
  });

  it('returns from review without saving and keeps unsaved values across a language change', async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await ready();

    await replace(user, messages().nameEn, 'Unsaved Hospital');
    await user.click(screen.getByRole('button', { name: messages().review }));
    await user.click(screen.getByRole('button', { name: messages().back }));

    preferences.locale = 'bn';
    rerender(<StaffHospitalEditor {...props} />);

    expect(
      screen.getByRole('heading', { name: getStaffHospitalEditorMessages('bn').edit }),
    ).toBeDefined();
    expect(screen.getByDisplayValue('Unsaved Hospital')).toBeDefined();
    expect(detailsMock).toHaveBeenCalledTimes(1);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('offers deletion only to a super admin editing a saved hospital', async () => {
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffHospitalEditorMessages(preferences.locale).review;
    const saved = setup();

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();

    saved.rerender(<StaffHospitalEditor {...saved.props} canDelete />);
    expect(await screen.findByRole('button', { name: deletion.delete })).toBeTruthy();

    cleanup();
    const created = setup(null);
    created.rerender(<StaffHospitalEditor {...created.props} canDelete />);

    await screen.findByRole('button', { name: review });
    expect(screen.queryByRole('button', { name: deletion.delete })).toBeNull();
  });

  it('locks the form while deleting the hospital and reloads the list afterwards', async () => {
    vi.mocked(sendStaffDeletion).mockResolvedValue({ status: 'deleted' });
    const deletion = getStaffDeletionMessages(preferences.locale);
    const review = getStaffHospitalEditorMessages(preferences.locale).review;
    const user = userEvent.setup();
    const { container, rerender, props } = setup();

    rerender(<StaffHospitalEditor {...props} canDelete />);
    await user.click(await screen.findByRole('button', { name: deletion.delete }));

    const fields = container.querySelector('fieldset');
    expect(fields?.disabled).toBe(true);
    expect(screen.queryByRole('button', { name: review })).toBeNull();

    await user.click(screen.getByRole('button', { name: deletion.cancel }));
    expect(fields?.disabled).toBe(false);
    expect(screen.getByRole('button', { name: review })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: deletion.delete }));
    await user.click(screen.getByRole('button', { name: deletion.confirm }));

    expect(vi.mocked(sendStaffDeletion)).toHaveBeenCalledExactlyOnceWith('hospital', {
      hospitalId: hospital.hospital_id,
      recordId: hospital.hospital_id,
      expectedRevision: hospital.revision,
    });
    expect(props.onReload).toHaveBeenCalledExactlyOnceWith(null);
  });
});

describe('StaffHospitalList hospital editing', () => {
  const listed = [
    { name: 'First', id: '10000000-0000-4000-8000-00000000000a' },
    { name: 'Second', id: hospitalId },
    { name: 'Third', id: '10000000-0000-4000-8000-00000000000c' },
  ];

  function list(rename = false): StaffHospitalsResult {
    return {
      status: 'resolved',
      data: {
        user_id: userId,
        hospitals: listed.map(({ name, id }) => ({
          hospital_id: id,
          name_bn: name,
          name_en: rename && id === hospitalId ? 'Renamed' : `${name} Hospital`,
          is_demo: true,
          is_active: true,
        })),
      },
    };
  }

  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
    preferences.locale = 'en';
    detailsMock.mockReset();
    listMock.mockReset();
    saveMock.mockReset();
    detailsMock.mockResolvedValue(details());
  });

  afterEach(() => {
    cleanup();
  });

  it('shows add and edit actions only to super admins', async () => {
    listMock.mockResolvedValue(list());
    const { unmount } = render(
      <StaffHospitalList userId={userId} canEditHospitals={false} onCheckState={vi.fn()} />,
    );

    await screen.findByText('Second Hospital');

    expect(screen.queryByRole('button', { name: messages().create })).toBeNull();
    expect(
      screen.queryByRole('button', { name: `${messages().edit}: Second Hospital` }),
    ).toBeNull();

    unmount();
    render(<StaffHospitalList userId={userId} canEditHospitals onCheckState={vi.fn()} />);

    expect(await screen.findByRole('button', { name: messages().create })).toBeDefined();
    expect(
      screen.getByRole('button', { name: `${messages().edit}: Second Hospital` }),
    ).toBeDefined();
  });

  it('opens an empty editor in place of the list and returns on cancel', async () => {
    const user = userEvent.setup();
    listMock.mockResolvedValue(list());
    render(<StaffHospitalList userId={userId} canEditHospitals onCheckState={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: messages().create }));

    expect(screen.getByRole('heading', { name: messages().create })).toBeDefined();
    expect(screen.queryByText('Second Hospital')).toBeNull();
    expect(screen.queryByRole('button', { name: messages().create })).toBeNull();

    await user.click(screen.getByRole('button', { name: messages().cancel }));

    expect(screen.getByText('Second Hospital')).toBeDefined();
    expect(detailsMock).not.toHaveBeenCalled();
  });

  it('closes an open management panel when editing starts', async () => {
    const user = userEvent.setup();
    const hospitalsText = getStaffHospitalsMessages('en');
    listMock.mockResolvedValue(list());
    render(<StaffHospitalList userId={userId} canEditHospitals onCheckState={vi.fn()} />);

    await user.click(
      await screen.findByRole('button', { name: `${hospitalsText.manage}: Second Hospital` }),
    );
    await user.click(screen.getByRole('button', { name: `${messages().edit}: Second Hospital` }));
    await user.click(await screen.findByRole('button', { name: messages().cancel }));

    expect(
      screen.getByRole('button', { name: `${hospitalsText.manage}: Second Hospital` }),
    ).toHaveProperty('ariaExpanded', 'false');
  });

  it('shows the saved hospital after loading the current list', async () => {
    const user = userEvent.setup();
    listMock.mockResolvedValueOnce(list()).mockResolvedValueOnce(list(true));
    saveMock.mockResolvedValue({
      status: 'saved',
      data: { ...hospital, name_en: 'Renamed', revision: 4 },
    });
    render(<StaffHospitalList userId={userId} canEditHospitals onCheckState={vi.fn()} />);

    await user.click(
      await screen.findByRole('button', { name: `${messages().edit}: Second Hospital` }),
    );
    await ready();
    await replace(user, messages().nameEn, 'Renamed');
    await confirmSave(user);
    await screen.findByText(messages().saved);

    expect(scrollIntoView).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages().reload }));

    const editButton = await screen.findByRole('button', { name: `${messages().edit}: Renamed` });

    await waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
    });
    expect(scrollIntoView.mock.contexts[0]).toBe(editButton.closest('li'));
    expect(document.activeElement).toBe(editButton);
    expect(listMock).toHaveBeenCalledTimes(2);
  });
});
