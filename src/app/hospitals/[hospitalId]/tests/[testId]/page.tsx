import { notFound } from 'next/navigation';

import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { listCurrentNotices } from '@/features/notices/services/list-current-notices';
import { selectTestNotices } from '@/features/notices/utils/select-notices';
import { listReportRooms } from '@/features/reports/services/list-report-rooms';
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

  const [test, notices, rooms] = await Promise.all([
    getPublicTestDetail(hospitalId.data, testId.data),
    listCurrentNotices(hospitalId.data).catch(() => null),
    listReportRooms(hospitalId.data).catch(() => null),
  ]);

  if (test === null) {
    notFound();
  }

  return (
    <HospitalTestDetailPage
      test={test}
      notices={notices === null ? null : selectTestNotices(notices, test)}
      rooms={rooms}
    />
  );
}
