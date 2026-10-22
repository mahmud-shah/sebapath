import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { testDetailBn } from '@/shared/i18n/test-detail.bn';
import { testDetailEn } from '@/shared/i18n/test-detail.en';

import type { PublicTestSummary } from '../types/public-test-summary';
import { TestSummaryCard } from './TestSummaryCard';

const testSummary: PublicTestSummary = {
  test_id: '40000000-0000-4000-8000-000000000001',
  hospital_id: '10000000-0000-4000-8000-000000000001',
  department_id: '20000000-0000-4000-8000-000000000001',
  room_id: null,
  slug: 'cbc',
  name_bn: 'সিবিসি — ডেমো',
  name_en: 'CBC — Demo',
  fasting_required: null,
  cost_type: null,
  cost_amount: null,
  price_verified_at: null,
  updated_at: '2026-10-21T00:00:00+00:00',
};

describe('TestSummaryCard', () => {
  it.each([
    { locale: 'bn' as const, action: testDetailBn.openDetails },
    { locale: 'en' as const, action: testDetailEn.openDetails },
  ])('provides one labelled detail link in $locale', ({ locale, action }) => {
    const html = renderToStaticMarkup(<TestSummaryCard test={testSummary} locale={locale} />);

    expect(html.match(/<a\b/g)).toHaveLength(1);
    expect(html).toContain(`/hospitals/${testSummary.hospital_id}/tests/${testSummary.test_id}`);
    expect(html).toContain(testSummary.name_bn);
    expect(html).toContain(testSummary.name_en);
    expect(html).toContain(action);
    expect(html).toContain('lang="bn"');
    expect(html).toContain('lang="en"');
  });

  it('escapes markup in test names', () => {
    const html = renderToStaticMarkup(
      <TestSummaryCard
        test={{
          ...testSummary,
          name_bn: '<script>alert(1)</script>',
        }}
        locale="bn"
      />,
    );

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
