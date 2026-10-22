import { navigationConfig } from '@/shared/config/navigation';

export function getTestDetailHref(hospitalId: string, testId: string): string {
  return (
    `${navigationConfig.hospitalsRoot}/${encodeURIComponent(hospitalId)}` +
    `/${navigationConfig.testDirectorySegment}/${encodeURIComponent(testId)}`
  );
}
