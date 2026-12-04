import { z } from 'zod';

import { staffInvitesConfig } from '@/shared/config/staff-invites';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

const timestampSchema = z.iso.datetime({ offset: true });

export const inviteTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export const staffEmailSchema = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(
    z
      .string()
      .min(3)
      .max(320)
      .regex(/^[^@\s]+@[^@\s]+$/),
  );

export const staffPasswordSchema = z
  .string()
  .min(staffInvitesConfig.passwordMinLength)
  .refine(
    (value) => new TextEncoder().encode(value).length <= staffInvitesConfig.passwordMaxBytes,
    { message: 'The password is too long.' },
  );

export const staffInviteCreateSchema = z.strictObject({
  hospitalId: uuidSchema,
  email: staffEmailSchema,
});

export const staffInvitesQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffInviteRevokeSchema = z.strictObject({
  hospitalId: uuidSchema,
  inviteId: uuidSchema,
});

export const staffInviteOpenSchema = z.strictObject({
  token: z.string().regex(inviteTokenPattern),
});

export const staffInviteAcceptSchema = z.strictObject({
  token: z.string().regex(inviteTokenPattern),
  password: staffPasswordSchema,
});

export const createdStaffInviteSchema = z.strictObject({
  user_id: uuidSchema,
  invite_id: uuidSchema,
  email: z.string().min(3),
  hospital_id: uuidSchema,
  expires_at: timestampSchema,
});

export const pendingStaffInviteSchema = z.strictObject({
  invite_id: uuidSchema,
  email: z.string().min(3),
  created_at: timestampSchema,
  expires_at: timestampSchema,
  expired: z.boolean(),
});

export const staffInvitesResponseSchema = z.strictObject({
  user_id: uuidSchema,
  hospital_id: uuidSchema,
  invites: z.array(pendingStaffInviteSchema).max(staffInvitesConfig.maxListedInvites),
});

export const openedStaffInviteSchema = z.strictObject({
  invite_id: uuidSchema,
  email: z.string().min(3),
  expires_at: timestampSchema,
  hospital_id: uuidSchema,
  hospital_name_bn: z.string().min(1),
  hospital_name_en: z.string().min(1),
});
