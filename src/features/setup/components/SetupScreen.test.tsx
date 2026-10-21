import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SetupScreen } from '@/features/setup/components/SetupScreen';
import { bn } from '@/shared/i18n/bn';
import { en } from '@/shared/i18n/en';

describe('setup screen', () => {
  it.each([
    { locale: 'bn', messages: bn },
    { locale: 'en', messages: en },
  ])('renders the $locale development screen', ({ messages }) => {
    const html = renderToStaticMarkup(
      <SetupScreen messages={messages.setup} navigation={messages.navigation} />,
    );

    expect(html.match(/<main\b/g)).toHaveLength(1);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain(messages.setup.brand);
    expect(html).toContain(messages.setup.notice);
    expect(html).toContain(messages.setup.privacy);
    expect(html).toContain(messages.navigation.skipToContent);
  });

  it('provides matching translation keys and intact Bangla text', () => {
    expect(Object.keys(bn.metadata).sort()).toEqual(Object.keys(en.metadata).sort());
    expect(Object.keys(bn.setup).sort()).toEqual(Object.keys(en.setup).sort());
    expect(Object.keys(bn.preferences).sort()).toEqual(Object.keys(en.preferences).sort());
    expect(Object.keys(bn.navigation).sort()).toEqual(Object.keys(en.navigation).sort());

    for (const value of Object.values(bn.setup)) {
      expect(value).toMatch(/[\u0980-\u09FF]/);
      expect(value).not.toContain('\uFFFD');
    }

    for (const value of Object.values(en.setup)) {
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('escapes markup and preserves long translated text', () => {
    const longText = 'বাংলা'.repeat(500);
    const messages = {
      ...bn.setup,
      description: `<script>alert(1)</script>${longText}`,
    };

    const html = renderToStaticMarkup(
      <SetupScreen messages={messages} navigation={bn.navigation} />,
    );

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain(longText);
  });
});
