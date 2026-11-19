// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getStaffChallengeMessages } from '@/shared/i18n/get-staff-challenge-messages';
import { getStaffMfaMessages } from '@/shared/i18n/get-staff-mfa-messages';

import { verifyStaffMfa } from '../services/verify-staff-mfa';
import type { StaffMfaFactor } from '../types/staff-mfa-state';
import { StaffMfaChallenge } from './StaffMfaChallenge';
import { getStaffRecoveryMessages } from '@/shared/i18n/get-staff-recovery-messages';

import { removeUnfinishedStaffMfa } from '../services/remove-unfinished-staff-mfa';

const preferences = vi.hoisted(() => ({
  locale: 'en' as 'bn' | 'en',
}));

vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => preferences,
}));

vi.mock('../services/verify-staff-mfa', () => ({
  verifyStaffMfa: vi.fn(),
}));

vi.mock('../services/remove-unfinished-staff-mfa', () => ({
  removeUnfinishedStaffMfa: vi.fn(),
}));

const verifyMock = vi.mocked(verifyStaffMfa);
const recoveryMock = vi.mocked(removeUnfinishedStaffMfa);

const userId = '98000000-0000-4000-8000-000000000001';
const otherUserId = '98000000-0000-4000-8000-000000000002';

const firstFactor = {
  id: '98000000-0000-4000-8000-000000000003',
  friendlyName: 'Primary',
} as const satisfies StaffMfaFactor;

const secondFactor = {
  id: '98000000-0000-4000-8000-000000000004',
  friendlyName: null,
} as const satisfies StaffMfaFactor;

const factors = [firstFactor, secondFactor];

describe('StaffMfaChallenge', () => {
  beforeEach(() => {
    preferences.locale = 'en';
    verifyMock.mockReset();
    verifyMock.mockResolvedValue({ status: 'verified' });
    recoveryMock.mockReset();
    recoveryMock.mockResolvedValue({ status: 'removed' });
  });

  afterEach(() => {
    cleanup();
  });

  it.each(['bn', 'en'] as const)('shows unfinished enrollment instructions in %s', (locale) => {
    preferences.locale = locale;
    const messages = getStaffChallengeMessages(locale);

    render(
      <StaffMfaChallenge
        userId={userId}
        factors={[firstFactor]}
        unfinished
        onVerified={vi.fn()}
        onCheckState={vi.fn()}
      />,
    );

    expect(screen.getByText(messages.unfinished)).toBeDefined();
    expect(screen.getByText(messages.missingSetup)).toBeDefined();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it('verifies the selected factor and clears the code when selection changes', async () => {
    const user = userEvent.setup();
    const onVerified = vi.fn();
    const messages = getStaffMfaMessages('en');

    render(
      <StaffMfaChallenge
        userId={userId}
        factors={factors}
        unfinished={false}
        onVerified={onVerified}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('textbox', { name: messages.code }));
    await user.paste('123456');

    await user.selectOptions(screen.getByRole('combobox'), secondFactor.id);

    const input = screen.getByRole('textbox', {
      name: messages.code,
    }) as HTMLInputElement;

    expect(input.value).toBe('');

    await user.click(input);
    await user.paste('012345');
    await user.click(screen.getByRole('button', { name: messages.submit }));

    expect(await screen.findByText(messages.verifiedTitle)).toBeDefined();
    expect(verifyMock).toHaveBeenCalledExactlyOnceWith({
      factorId: secondFactor.id,
      code: '012345',
    });
    expect(onVerified).toHaveBeenCalledTimes(1);
  });

  it('offers a state check when no factors are available', async () => {
    const user = userEvent.setup();
    const onCheckState = vi.fn();
    const messages = getStaffChallengeMessages('en');

    render(
      <StaffMfaChallenge
        userId={userId}
        factors={[]}
        unfinished={false}
        onVerified={vi.fn()}
        onCheckState={onCheckState}
      />,
    );

    expect(screen.getByText(messages.unavailableTitle)).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();

    await user.click(screen.getByRole('button', { name: messages.checkState }));

    expect(onCheckState).toHaveBeenCalledTimes(1);
    expect(verifyMock).not.toHaveBeenCalled();
  });

  it('preserves the selected factor and code when language changes', async () => {
    const user = userEvent.setup();
    const props = {
      userId,
      factors,
      unfinished: false,
      onVerified: vi.fn(),
      onCheckState: vi.fn(),
    };

    const { rerender } = render(<StaffMfaChallenge {...props} />);

    await user.selectOptions(screen.getByRole('combobox'), secondFactor.id);

    await user.type(
      screen.getByRole('textbox', {
        name: getStaffMfaMessages('en').code,
      }),
      '012',
    );

    preferences.locale = 'bn';
    rerender(<StaffMfaChallenge {...props} />);

    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe(secondFactor.id);

    expect(
      (
        screen.getByRole('textbox', {
          name: getStaffMfaMessages('bn').code,
        }) as HTMLInputElement
      ).value,
    ).toBe('012');
  });

  it('clears the code when the account changes', async () => {
    const user = userEvent.setup();
    const props = {
      factors: [firstFactor],
      unfinished: false,
      onVerified: vi.fn(),
      onCheckState: vi.fn(),
    };

    const { rerender } = render(<StaffMfaChallenge {...props} userId={userId} />);

    await user.type(
      screen.getByRole('textbox', {
        name: getStaffMfaMessages('en').code,
      }),
      '123',
    );

    rerender(<StaffMfaChallenge {...props} userId={otherUserId} />);

    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('');
  });

  it('selects an available factor after the previous selection is removed', async () => {
    const user = userEvent.setup();
    const props = {
      userId,
      unfinished: false,
      onVerified: vi.fn(),
      onCheckState: vi.fn(),
    };

    const { rerender } = render(<StaffMfaChallenge {...props} factors={factors} />);

    await user.selectOptions(screen.getByRole('combobox'), secondFactor.id);

    await user.type(
      screen.getByRole('textbox', {
        name: getStaffMfaMessages('en').code,
      }),
      '123',
    );

    rerender(<StaffMfaChallenge {...props} factors={[firstFactor]} />);

    expect(screen.queryByRole('combobox')).toBeNull();
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('');
  });

  it.each(['bn', 'en'] as const)(
    'requires confirmation before discarding setup in %s',
    async (locale) => {
      preferences.locale = locale;
      const user = userEvent.setup();
      const messages = getStaffRecoveryMessages(locale);
      const onCheckState = vi.fn();

      render(
        <StaffMfaChallenge
          userId={userId}
          factors={factors}
          unfinished
          onVerified={vi.fn()}
          onCheckState={onCheckState}
        />,
      );

      await user.selectOptions(screen.getByRole('combobox'), secondFactor.id);
      await user.click(screen.getByRole('button', { name: messages.restart }));

      expect(recoveryMock).not.toHaveBeenCalled();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('combobox')).toBeNull();
      expect(screen.getByText(messages.description)).toBeDefined();

      await user.click(screen.getByRole('button', { name: messages.confirm }));

      expect(await screen.findByText(messages.removedTitle)).toBeDefined();
      expect(recoveryMock).toHaveBeenCalledExactlyOnceWith({
        userId,
        factorId: secondFactor.id,
      });
      expect(onCheckState).toHaveBeenCalledTimes(1);
    },
  );

  it('cancels recovery without removing a factor and restores focus', async () => {
    const user = userEvent.setup();
    const messages = getStaffRecoveryMessages('en');

    render(
      <StaffMfaChallenge
        userId={userId}
        factors={[firstFactor]}
        unfinished
        onVerified={vi.fn()}
        onCheckState={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: messages.restart }));
    await user.click(screen.getByRole('button', { name: messages.cancel }));

    expect(recoveryMock).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: messages.restart }));
  });

  it('does not offer recovery for verified authenticators', () => {
    render(
      <StaffMfaChallenge
        userId={userId}
        factors={[firstFactor]}
        unfinished={false}
        onVerified={vi.fn()}
        onCheckState={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole('button', {
        name: getStaffRecoveryMessages('en').restart,
      }),
    ).toBeNull();

    expect(recoveryMock).not.toHaveBeenCalled();
  });

  it('requires a state check after an uncertain removal result', async () => {
    const user = userEvent.setup();
    const messages = getStaffRecoveryMessages('en');
    const onCheckState = vi.fn();

    recoveryMock.mockResolvedValue({
      status: 'error',
      kind: 'unavailable',
    });

    render(
      <StaffMfaChallenge
        userId={userId}
        factors={[firstFactor]}
        unfinished
        onVerified={vi.fn()}
        onCheckState={onCheckState}
      />,
    );

    await user.click(screen.getByRole('button', { name: messages.restart }));
    await user.click(screen.getByRole('button', { name: messages.confirm }));

    expect(await screen.findByText(messages.unavailable)).toBeDefined();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: messages.confirm })).toBeNull();

    expect(onCheckState).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: messages.checkState }));

    expect(onCheckState).toHaveBeenCalledTimes(1);
    expect(recoveryMock).toHaveBeenCalledTimes(1);
  });
});
