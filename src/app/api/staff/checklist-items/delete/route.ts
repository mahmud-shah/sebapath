import type { NextRequest, NextResponse } from 'next/server';

import { respondToStaffDeletion } from '@/features/staff-deletion/services/respond-to-staff-deletion';

export const dynamic = 'force-dynamic';

export function POST(request: NextRequest): Promise<NextResponse> {
  return respondToStaffDeletion(request, 'checklist-item');
}
