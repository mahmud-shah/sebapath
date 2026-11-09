import type { z } from 'zod';

import type { staffRoomChangeSchema, staffRoomSchema } from '../utils/staff-room.schema';

export type StaffRoomChange = z.infer<typeof staffRoomChangeSchema>;

export type StaffRoom = z.infer<typeof staffRoomSchema>;
