export const noticeTypes = [
  'general',
  'service_unavailable',
  'schedule_change',
  'relocation',
] as const;

export type NoticeType = (typeof noticeTypes)[number];

export function toNoticeType(value: string): NoticeType {
  return noticeTypes.find((type) => type === value) ?? 'general';
}
