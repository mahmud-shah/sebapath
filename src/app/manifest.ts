import type { MetadataRoute } from 'next';

import { appConfig } from '@/shared/config/app';
import { installConfig } from '@/shared/config/install';
import { bn } from '@/shared/i18n/bn';
import { en } from '@/shared/i18n/en';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: installConfig.startUrl,
    name: `${bn.metadata.title} — ${en.metadata.title}`,
    short_name: bn.metadata.title,
    description: bn.metadata.description,
    lang: appConfig.defaultLocale,
    dir: 'ltr',
    start_url: installConfig.startUrl,
    scope: installConfig.startUrl,
    display: 'standalone',
    background_color: installConfig.backgroundColor,
    theme_color: installConfig.themeColor,
    icons: installConfig.icons.map((icon) => ({ ...icon, type: 'image/png' })),
  };
}
