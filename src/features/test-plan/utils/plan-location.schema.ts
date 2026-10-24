import { z } from 'zod';

const roomSchema = z.object({
  room_id: z.uuid(),
  name_bn: z.string().nullable(),
  name_en: z.string().nullable(),
  building_name_bn: z.string().nullable(),
  building_name_en: z.string().nullable(),
  floor_number: z.number().int().nullable(),
  floor_label_bn: z.string().nullable(),
  floor_label_en: z.string().nullable(),
  room_number: z.string().nullable(),
  directions_bn: z.string().nullable(),
  directions_en: z.string().nullable(),
});

export const planLocationSchema = z
  .object({
    test_id: z.uuid(),
    hospital_id: z.uuid(),
    name_bn: z.string().trim().min(1),
    name_en: z.string().trim().min(1),
    room_id: z.uuid().nullable(),
    room: roomSchema.nullable(),
    hospital: z.object({
      hospital_id: z.uuid(),
      is_demo: z.boolean(),
    }),
  })
  .refine((test) => test.hospital.hospital_id === test.hospital_id, {
    message: 'Hospital identity does not match the test.',
  })
  .refine((test) => test.room === null || test.room.room_id === test.room_id, {
    message: 'Room identity does not match the assigned room.',
  });

export type PlanLocationRecord = z.infer<typeof planLocationSchema>;
