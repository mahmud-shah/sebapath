import { z } from 'zod';

export const brokerReportResponseSchema = z.object({
  data: z.object({
    report_id: z.uuid(),
  }),
});
