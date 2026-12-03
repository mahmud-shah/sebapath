export const offlineConfig = {
  serviceWorkerPath: '/sw.js',
  serviceWorkerScope: '/',
  offlinePath: '/offline',
  saveMessageType: 'sebapath:save-pages',
  savedAtHeader: 'X-Sebapath-Saved-At',
} as const;
