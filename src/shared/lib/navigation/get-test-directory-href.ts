import { navigationConfig } from '@/shared/config/navigation';
import { testDirectoryConfig } from '@/shared/config/test-directory';

export function getTestDirectoryHref(
  hospitalId: string,
  page: number = testDirectoryConfig.defaultPage,
  pageSize: number = testDirectoryConfig.defaultPageSize,
): string {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });

  return `${navigationConfig.hospitalsRoot}/${encodeURIComponent(hospitalId)}/${navigationConfig.testDirectorySegment}?${query.toString()}`;
}
