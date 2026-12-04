export const offlineConfig = {
  serviceWorkerPath: '/sw.js',
  serviceWorkerScope: '/',
  offlinePath: '/offline',
  saveMessageType: 'sebapath:save-pages',
  savedCopyMessageType: 'sebapath:saved-copy',
  savedCopyReplyMs: 2_000,
  savedAtHeader: 'X-Sebapath-Saved-At',
} as const;
