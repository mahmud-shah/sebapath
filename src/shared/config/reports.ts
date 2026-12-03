export const reportsConfig = {
  categories: ['broker_solicitation', 'overcharging', 'unofficial_payment'],
  places: [
    'main_gate',
    'ticket_counter',
    'payment_counter',
    'pharmacy',
    'corridor',
    'outside_hospital',
  ],
  maxRoomChoices: 500,
  maxBodyBytes: 1_024,
  rateLimitRetryAfterSeconds: 60,
  errorStatuses: {
    HOSPITAL_NOT_FOUND: 404,
    REPORT_ROOM_UNAVAILABLE: 400,
    REPORT_RATE_LIMITED: 429,
    INVALID_REPORT_BODY: 400,
  },
} as const;
