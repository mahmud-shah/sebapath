// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Tabs } from './Tabs';

function Example() {
  const [selectedId, setSelectedId] = useState('first');

  return (
    <Tabs
      label="Sections"
      selectedId={selectedId}
      onSelect={setSelectedId}
      tabs={[
        { id: 'first', label: 'First', content: <input aria-label="First draft" /> },
        { id: 'second', label: 'Second', content: <p>Second content</p> },
        { id: 'third', label: 'Third', content: <p>Third content</p> },
      ]}
    />
  );
}

function tab(name: string) {
  return screen.getByRole('tab', { name });
}

describe('Tabs', () => {
  afterEach(() => {
    cleanup();
  });

  it('links each tab to its panel and shows only the selected panel', () => {
    render(<Example />);

    const panel = screen.getByRole('tabpanel');

    expect(screen.getByRole('tablist', { name: 'Sections' })).toBeDefined();
    expect(tab('First').getAttribute('aria-selected')).toBe('true');
    expect(tab('First').getAttribute('aria-controls')).toBe(panel.id);
    expect(panel.getAttribute('aria-labelledby')).toBe(tab('First').id);
    expect(
      screen.getByText('Second content').closest('[role="tabpanel"]')?.hasAttribute('hidden'),
    ).toBe(true);
  });

  it('keeps only the selected tab in the keyboard tab order', () => {
    render(<Example />);

    expect(tab('First').tabIndex).toBe(0);
    expect(tab('Second').tabIndex).toBe(-1);
    expect(tab('Third').tabIndex).toBe(-1);
  });

  it('selects a tab on click', async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.click(tab('Second'));

    expect(tab('Second').getAttribute('aria-selected')).toBe('true');
    expect(tab('First').getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tabpanel').textContent).toBe('Second content');
  });

  it('moves selection and focus with arrow, Home and End keys, wrapping at the ends', async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.click(tab('First'));

    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab('Second'));
    expect(tab('Second').getAttribute('aria-selected')).toBe('true');

    await user.keyboard('{End}');
    expect(document.activeElement).toBe(tab('Third'));

    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab('First'));

    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(tab('Third'));

    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(tab('First'));
    expect(tab('First').getAttribute('aria-selected')).toBe('true');
  });

  it('keeps unsaved input in a hidden panel', async () => {
    const user = userEvent.setup();
    render(<Example />);

    await user.type(screen.getByRole('textbox', { name: 'First draft' }), 'Draft');
    await user.click(tab('Second'));
    await user.click(tab('First'));

    expect(screen.getByRole('textbox', { name: 'First draft' })).toHaveProperty('value', 'Draft');
  });
});
