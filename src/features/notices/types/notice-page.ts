import type { PublicNotice } from './public-notice';

export type NoticePage = {
  data: PublicNotice[];
  pagination: {
    page: number;
    page_size: number;
    has_more: boolean;
  };
};
