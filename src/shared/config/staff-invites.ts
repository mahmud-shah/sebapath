export const staffInvitesConfig = {
  pagePath: '/staff/invite',
  tokenBytes: 32,
  passwordMinLength: 12,
  passwordMaxBytes: 72,
  maxBodyBytes: 1_024,
  maxListedInvites: 100,
} as const;
