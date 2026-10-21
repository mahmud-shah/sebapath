import { preferencesConfig } from '@/shared/config/preferences';

export function getPreferenceInitializationScript(): string {
  const storageKey = JSON.stringify(preferencesConfig.storageKey);
  const mediaQuery = JSON.stringify(preferencesConfig.systemThemeQuery);

  return `(function(){try{var p=JSON.parse(localStorage.getItem(${storageKey})||'{}');var t=p&&p.theme;if(t!=='light'&&t!=='dark'){t=window.matchMedia(${mediaQuery}).matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;
}
