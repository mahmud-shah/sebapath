import { describe, expect, it } from 'vitest';

import { noticeTypes, toNoticeType } from './notice-type';

describe('toNoticeType', () => {
  it.each(noticeTypes)('keeps %s', (type) => {
    expect(toNoticeType(type)).toBe(type);
  });

  it.each(['holiday', '', 'General'])('treats %j as a general notice', (value) => {
    expect(toNoticeType(value)).toBe('general');
  });
});
