import { notFound } from 'next/navigation';

import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { HospitalTestDetailPage } from '@/features/tests/components/HospitalTestDetailPage';
import { getPublicTestDetail } from '@/features/tests/services/get-public-test-detail';
import { testIdSchema } from '@/features/tests/utils/test-id.schema';

export const dynamic = 'force-dynamic';

type TestDetailPageProps = Readonly<{
  params: Promise<{
    hospitalId: string;
    testId: string;
  }>;
}>;

export default async function TestDetailPage({ params }: TestDetailPageProps) {
  const values = await params;
  const hospitalId = hospitalIdSchema.safeParse(values.hospitalId);
  const testId = testIdSchema.safeParse(values.testId);

  if (!hospitalId.success || !testId.success) {
    notFound();
  }

  const test = await getPublicTestDetail(hospitalId.data, testId.data);

  if (test === null) {
    notFound();
  }

  return <HospitalTestDetailPage test={test} />;
}
