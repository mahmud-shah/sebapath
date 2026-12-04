import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { OfflineNotice } from './OfflineNotice';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('@/shared/preferences/hooks/use-preferences', () => ({
  usePreferences: () => ({ locale: 'bn' }),
}));

describe('OfflineNotice on the server', () => {
  it('renders nothing without touching browser objects', () => {
    expect(typeof window).toBe('undefined');
    expect(renderToString(<OfflineNotice />)).toBe('');
  });
});
