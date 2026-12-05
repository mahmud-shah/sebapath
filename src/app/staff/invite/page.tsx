import type { Metadata } from 'next';

import { StaffInviteAcceptPage } from '@/features/staff-invites/components/StaffInviteAcceptPage';

export const metadata: Metadata = {
  referrer: 'no-referrer',
};

export default function StaffInvitePage() {
  return <StaffInviteAcceptPage />;
}
