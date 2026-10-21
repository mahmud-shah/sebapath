// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button';
import { StatusMessage } from './StatusMessage';

afterEach(() => {
  cleanup();
});

describe('StatusMessage', () => {
  it('renders static information without announcing it as an alert', () => {
    render(
      <StatusMessage
        title="কোনো পরীক্ষা যোগ করা হয়নি"
        description="পরীক্ষার তালিকা থেকে একটি পরীক্ষা বেছে নিন।"
        headingLevel={3}
      />,
    );

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'কোনো পরীক্ষা যোগ করা হয়নি',
      }),
    ).toBeDefined();

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('supports a polite live region for changing status', () => {
    const { rerender } = render(<StatusMessage title="তথ্য লোড হচ্ছে" live="polite" />);

    const region = screen.getByRole('status');

    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.getAttribute('aria-atomic')).toBe('true');

    rerender(
      <StatusMessage
        title="তথ্য পাওয়া গেছে"
        description="পরীক্ষার তালিকা প্রস্তুত।"
        live="polite"
      />,
    );

    expect(screen.getByRole('status').textContent).toContain('তথ্য পাওয়া গেছে');
  });

  it('supports an error announcement and a keyboard-accessible retry action', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();

    render(
      <StatusMessage
        title="তথ্য আনা যায়নি"
        description="ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।"
        tone="error"
        live="assertive"
        action={<Button onClick={retry}>আবার চেষ্টা করুন</Button>}
      />,
    );

    expect(screen.getByRole('alert').getAttribute('aria-live')).toBe('assertive');

    await user.tab();

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' }));

    await user.keyboard('{Enter}');

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
