import { z } from 'zod';

import { timestampMicroseconds } from './notice-time';

export const noticeTypes = [
  'general',
  'service_unavailable',
  'schedule_change',
  'relocation',
] as const;

export const noticeLimits = {
  titleMaxLength: 240,
  messageMaxLength: 3000,
} as const;

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

const revisionSchema = z.int().min(0).max(Number.MAX_SAFE_INTEGER);

const timestampSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => timestampMicroseconds(value) !== null, {
    message: 'Timestamps may have at most microsecond precision.',
  });

function textSchema(maxLength: number) {
  return z
    .string()
    .transform((value) => value.replace(/^ +| +$/g, ''))
    .refine(
      (value) => {
        const length = Array.from(value).length;
        return length >= 1 && length <= maxLength;
      },
      { message: `Must contain between 1 and ${maxLength} characters.` },
    );
}

const titleSchema = textSchema(noticeLimits.titleMaxLength);
const messageSchema = textSchema(noticeLimits.messageMaxLength);
const noticeTypeSchema = z.enum(noticeTypes);

function endsAfterStart(startsAt: string | null, endsAt: string | null): boolean {
  if (startsAt === null || endsAt === null) {
    return true;
  }

  const start = timestampMicroseconds(startsAt);
  const end = timestampMicroseconds(endsAt);

  return start === null || end === null || end > start;
}

export const staffNoticeChangeSchema = z
  .strictObject({
    hospitalId: uuidSchema,
    noticeId: uuidSchema.nullable(),
    testId: uuidSchema.nullable(),
    roomId: uuidSchema.nullable(),
    titleBn: titleSchema,
    titleEn: titleSchema,
    messageBn: messageSchema,
    messageEn: messageSchema,
    noticeType: noticeTypeSchema,
    startsAt: timestampSchema.nullable(),
    endsAt: timestampSchema.nullable(),
    isActive: z.boolean(),
    expectedRevision: revisionSchema.nullable(),
  })
  .superRefine((value, context) => {
    if (!endsAfterStart(value.startsAt, value.endsAt)) {
      context.addIssue({
        code: 'custom',
        path: ['endsAt'],
        message: 'A notice must end after it starts.',
      });
    }

    if (value.noticeId === null && value.expectedRevision !== null) {
      context.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'A new notice must have a null expected revision.',
      });
    }

    if (value.noticeId !== null && value.expectedRevision === null) {
      context.addIssue({
        code: 'custom',
        path: ['expectedRevision'],
        message: 'An existing notice requires its current revision.',
      });
    }
  });

export const staffNoticeSchema = z
  .strictObject({
    notice_id: uuidSchema,
    hospital_id: uuidSchema,
    test_id: uuidSchema.nullable(),
    room_id: uuidSchema.nullable(),
    title_bn: titleSchema,
    title_en: titleSchema,
    message_bn: messageSchema,
    message_en: messageSchema,
    notice_type: noticeTypeSchema,
    starts_at: timestampSchema,
    ends_at: timestampSchema.nullable(),
    is_active: z.boolean(),
    revision: revisionSchema,
  })
  .superRefine((value, context) => {
    if (!endsAfterStart(value.starts_at, value.ends_at)) {
      context.addIssue({
        code: 'custom',
        path: ['ends_at'],
        message: 'A notice must end after it starts.',
      });
    }
  });
