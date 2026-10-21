import type { z } from 'zod';

import type { brokerReportSchema } from '../utils/broker-report.schema';

export type BrokerReportInput = z.infer<typeof brokerReportSchema>;
