import { offlineConfig } from '@/shared/config/offline';

export function readServedCopy(): Promise<string | null> {
  const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;

  if (!worker) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const channel = new MessageChannel();

    const finish = (savedAt: string | null) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(savedAt);
    };

    const timer = setTimeout(() => finish(null), offlineConfig.savedCopyReplyMs);

    channel.port1.onmessage = (event: MessageEvent<unknown>) => {
      const savedAt =
        typeof event.data === 'object' && event.data !== null && 'savedAt' in event.data
          ? event.data.savedAt
          : null;

      finish(typeof savedAt === 'string' && Number.isFinite(Date.parse(savedAt)) ? savedAt : null);
    };

    worker.postMessage({ type: offlineConfig.savedCopyMessageType }, [channel.port2]);
  });
}
