// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { navigationConfig } from '@/shared/config/navigation';
import { bn } from '@/shared/i18n/bn';

import { PageShell } from './PageShell';

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('PageShell', () => {
  it('provides one main landmark, a header, a home link, and a footer', () => {
    render(
      <PageShell
        brand={bn.setup.brand}
        navigation={bn.navigation}
        footer={<p>{bn.setup.privacy}</p>}
      >
        <h1>{bn.setup.heading}</h1>
      </PageShell>,
    );

    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('banner')).toBeDefined();
    expect(screen.getByRole('contentinfo').textContent).toContain(bn.setup.privacy);

    const homeLink = screen.getByRole('link', {
      name: `${bn.setup.brand}: ${bn.navigation.home}`,
    });

    expect(homeLink.getAttribute('href')).toBe(navigationConfig.homeHref);
  });

  it('lets keyboard users skip the header and focus the main content', async () => {
    const user = userEvent.setup();

    render(
      <PageShell brand={bn.setup.brand} navigation={bn.navigation}>
        <h1>{bn.setup.heading}</h1>
      </PageShell>,
    );

    const skipLink = screen.getByRole('link', {
      name: bn.navigation.skipToContent,
    });

    await user.tab();

    expect(document.activeElement).toBe(skipLink);
    expect(skipLink.getAttribute('href')).toBe(`#${navigationConfig.mainContentId}`);

    await user.keyboard('{Enter}');

    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});
