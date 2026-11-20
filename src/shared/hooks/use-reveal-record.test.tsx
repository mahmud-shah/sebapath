// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useRevealRecord } from './use-reveal-record';

const scrollIntoView = vi.fn();

function List({
  recordId,
  ready,
  ids = ['first', 'second', 'third'],
}: Readonly<{ recordId: string | null; ready: boolean; ids?: string[] }>) {
  const target = useRevealRecord(recordId, ready);

  return ready ? (
    <ul>
      {ids.map((id) => (
        <li key={id} data-testid={`row-${id}`}>
          <button ref={target(id)}>{id}</button>
        </li>
      ))}
    </ul>
  ) : (
    <p>Loading</p>
  );
}

describe('useRevealRecord', () => {
  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    cleanup();
  });

  it('scrolls the record into the middle of the view and focuses it once loaded', () => {
    const { rerender, getByRole, getByTestId } = render(<List recordId="second" ready={false} />);

    expect(scrollIntoView).not.toHaveBeenCalled();

    rerender(<List recordId="second" ready />);

    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(getByTestId('row-second'));
    expect(document.activeElement).toBe(getByRole('button', { name: 'second' }));
  });

  it('works when the list is already loaded on mount', () => {
    const { getByRole } = render(<List recordId="third" ready />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(getByRole('button', { name: 'third' }));
  });

  it('reveals the record only once', () => {
    const { rerender } = render(<List recordId="second" ready />);

    rerender(<List recordId="second" ready={false} />);
    rerender(<List recordId="second" ready />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a record', () => {
    render(<List recordId={null} ready />);

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });

  it('does nothing when the record is no longer listed', () => {
    render(<List recordId="missing" ready />);

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.body);
  });
});
