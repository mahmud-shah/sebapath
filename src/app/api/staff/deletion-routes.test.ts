import { NextRequest, NextResponse } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { respondToStaffDeletion } from '@/features/staff-deletion/services/respond-to-staff-deletion';
import type { StaffDeletionKind } from '@/features/staff-deletion/types/staff-deletion';
import { staffApiConfig } from '@/shared/config/staff-api';

import * as checklistItems from './checklist-items/delete/route';
import * as departments from './departments/delete/route';
import * as hospitals from './hospitals/delete/route';
import * as notices from './notices/delete/route';
import * as rooms from './rooms/delete/route';
import * as tests from './tests/delete/route';

vi.mock('@/features/staff-deletion/services/respond-to-staff-deletion', () => ({
  respondToStaffDeletion: vi.fn(),
}));

const respond = vi.mocked(respondToStaffDeletion);

const routes = [
  { kind: 'hospital', route: hospitals },
  { kind: 'department', route: departments },
  { kind: 'room', route: rooms },
  { kind: 'test', route: tests },
  { kind: 'checklist-item', route: checklistItems },
  { kind: 'notice', route: notices },
] satisfies { kind: StaffDeletionKind; route: typeof rooms }[];

describe('staff deletion routes', () => {
  beforeEach(() => {
    respond.mockReset();
  });

  it('covers every deletion path', () => {
    expect(routes.map(({ kind }) => kind).sort()).toEqual(
      Object.keys(staffApiConfig.deletionPaths).sort(),
    );
  });

  it.each(routes)('sends $kind deletions to the shared handler', async ({ kind, route }) => {
    const response = NextResponse.json({ data: { status: 'deleted' } });
    const request = new NextRequest(`http://localhost:3001${staffApiConfig.deletionPaths[kind]}`, {
      method: 'POST',
    });
    respond.mockResolvedValue(response);

    expect(route.dynamic).toBe('force-dynamic');
    await expect(route.POST(request)).resolves.toBe(response);
    expect(respond).toHaveBeenCalledExactlyOnceWith(request, kind);
  });
});
