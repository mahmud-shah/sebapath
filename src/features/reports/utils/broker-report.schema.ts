import { z } from 'zod';

import { reportsConfig } from '@/shared/config/reports';

export const brokerReportSchema = z
  .strictObject({
    category: z.enum(reportsConfig.categories),
    room_id: z
      .uuid()
      .transform((roomId) => roomId.toLowerCase())
      .nullable()
      .optional(),
    place: z.enum(reportsConfig.places).nullable().optional(),
  })
  .refine((input) => !(input.room_id && input.place), {
    message: 'A report names either a room or a place.',
  });
