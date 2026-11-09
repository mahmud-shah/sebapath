import { z } from 'zod';

import { staffRoomSchema } from './staff-room.schema';

const uuidSchema = z.uuid().transform((value) => value.toLowerCase());

export const staffRoomsQuerySchema = z.strictObject({
  hospitalId: uuidSchema,
});

export const staffRoomsResponseSchema = z
  .strictObject({
    user_id: uuidSchema,
    hospital_id: uuidSchema,
    rooms: z.array(staffRoomSchema),
  })
  .superRefine((value, context) => {
    const roomIds = new Set<string>();
    const slugs = new Set<string>();

    value.rooms.forEach((room, index) => {
      if (room.hospital_id !== value.hospital_id) {
        context.addIssue({
          code: 'custom',
          path: ['rooms', index, 'hospital_id'],
          message: 'The room must belong to the requested hospital.',
        });
      }

      if (roomIds.has(room.room_id)) {
        context.addIssue({
          code: 'custom',
          path: ['rooms', index, 'room_id'],
          message: 'Room IDs must be unique.',
        });
      }

      if (slugs.has(room.slug)) {
        context.addIssue({
          code: 'custom',
          path: ['rooms', index, 'slug'],
          message: 'Room slugs must be unique within a hospital.',
        });
      }

      roomIds.add(room.room_id);
      slugs.add(room.slug);
    });
  });
