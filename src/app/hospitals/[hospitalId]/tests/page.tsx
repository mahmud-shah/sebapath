import { notFound } from 'next/navigation';

import { HospitalTestDirectoryPage } from '@/features/hospitals/components/HospitalTestDirectoryPage';
import { listPublicHospitals } from '@/features/hospitals/services/list-public-hospitals';
import { hospitalIdSchema } from '@/features/hospitals/utils/hospital-id.schema';
import { listCurrentNotices } from '@/features/notices/services/list-current-notices';
import { selectHospitalNotices } from '@/features/notices/utils/select-notices';
import { listPublicTests } from '@/features/tests/services/list-public-tests';
import { testDirectoryQuerySchema } from '@/features/tests/utils/test-directory-query.schema';

export const dynamic = 'force-dynamic';

type HospitalTestsPageProps = Readonly<{
  params: Promise<{ hospitalId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

export default async function HospitalTestsPage({ params, searchParams }: HospitalTestsPageProps) {
  const route = await params;
  const hospitalId = hospitalIdSchema.safeParse(route.hospitalId);
  const query = testDirectoryQuerySchema.safeParse(await searchParams);

  if (!hospitalId.success || !query.success) {
    notFound();
  }

  const hospitals = await listPublicHospitals();
  const hospital = hospitals.find((entry) => entry.hospital_id === hospitalId.data);

  if (hospital === undefined) {
    notFound();
  }

  const [directory, notices] = await Promise.all([
    listPublicTests(hospital.hospital_id, query.data.page, query.data.pageSize),
    listCurrentNotices(hospital.hospital_id).catch(() => null),
  ]);

  return (
    <HospitalTestDirectoryPage
      hospital={hospital}
      directory={directory}
      notices={notices === null ? null : selectHospitalNotices(notices)}
    />
  );
}
