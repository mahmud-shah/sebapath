// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { Input } from './Input';

afterEach(() => {
  cleanup();
});

describe('Input', () => {
  it('provides a label and accepts Bangla keyboard input', async () => {
    const user = userEvent.setup();

    render(
      <Input
        id="test-search"
        label="পরীক্ষার নাম"
        hint="বাংলা বা ইংরেজিতে লিখুন"
        type="search"
        name="query"
      />,
    );

    const input = screen.getByRole('searchbox', {
      name: 'পরীক্ষার নাম',
    });

    await user.tab();
    expect(document.activeElement).toBe(input);

    await user.type(input, 'ইসিজি');

    expect((input as HTMLInputElement).value).toBe('ইসিজি');
    expect(input.getAttribute('name')).toBe('query');
    expect(input.getAttribute('aria-describedby')).toBe('test-search-hint');
  });

  it('preserves external descriptions and associates hint and error text', () => {
    render(
      <>
        <p id="extra-instructions">প্রেসক্রিপশনে লেখা নাম ব্যবহার করুন</p>

        <Input
          id="test-name"
          label="পরীক্ষা"
          hint="পরীক্ষার নাম লিখুন"
          error="একটি পরীক্ষার নাম প্রয়োজন"
          aria-describedby="extra-instructions"
          required
        />
      </>,
    );

    const input = screen.getByRole('textbox', { name: 'পরীক্ষা' });

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(
      'extra-instructions test-name-hint test-name-error',
    );
    expect(document.getElementById('test-name-error')?.textContent).toBe(
      'একটি পরীক্ষার নাম প্রয়োজন',
    );
    expect((input as HTMLInputElement).required).toBe(true);
  });

  it('prevents editing when disabled and removes resolved error associations', async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <Input id="room" label="রুম" defaultValue="১০১" error="রুমটি পাওয়া যায়নি" />,
    );

    expect(screen.getByRole('textbox').getAttribute('aria-invalid')).toBe('true');

    rerender(<Input id="room" label="রুম" defaultValue="১০১" disabled />);

    const input = screen.getByRole('textbox', { name: 'রুম' });

    await user.type(input, '২');

    expect((input as HTMLInputElement).value).toBe('১০১');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toBeNull();
    expect(document.getElementById('room-error')).toBeNull();
  });
});
