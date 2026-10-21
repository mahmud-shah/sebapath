// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { usePublicResource } from './use-public-resource';

afterEach(() => {
  cleanup();
});

describe('usePublicResource', () => {
  it('loads a resource successfully', async () => {
    const load = vi.fn<(signal: AbortSignal) => Promise<string>>().mockResolvedValue('ready');

    const { result } = renderHook(() => usePublicResource('resource', load));

    expect(result.current.state.status).toBe('loading');

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: 'success',
        data: 'ready',
      });
    });
  });

  it('allows a failed request to be retried', async () => {
    const load = vi
      .fn<(signal: AbortSignal) => Promise<string>>()
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce('recovered');

    const { result } = renderHook(() => usePublicResource('resource', load));

    await waitFor(() => {
      expect(result.current.state.status).toBe('error');
    });

    act(() => {
      result.current.reload();
    });

    expect(result.current.state.status).toBe('loading');

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: 'success',
        data: 'recovered',
      });
    });

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('aborts the old request and ignores its late result after the key changes', async () => {
    let resolveFirst: (value: string) => void = () => {
      throw new Error('FIRST_REQUEST_NOT_INITIALIZED');
    };

    const first = new Promise<string>((resolve) => {
      resolveFirst = resolve;
    });

    const load = vi
      .fn<(signal: AbortSignal) => Promise<string>>()
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce('second');

    const { result, rerender } = renderHook(
      ({ resourceKey }) => usePublicResource(resourceKey, load),
      { initialProps: { resourceKey: 'first' } },
    );

    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(1);
    });

    rerender({ resourceKey: 'second' });

    expect(result.current.state.status).toBe('loading');

    await waitFor(() => {
      expect(result.current.state).toEqual({
        status: 'success',
        data: 'second',
      });
    });

    expect(load.mock.calls[0]?.[0].aborted).toBe(true);

    await act(async () => {
      resolveFirst('old result');
      await first;
    });

    expect(result.current.state).toEqual({
      status: 'success',
      data: 'second',
    });
  });
});
