import { LanguageToggle } from './LanguageToggle';
import styles from './PreferencesControls.module.css';
import { ThemeSelect } from './ThemeSelect';

export function PreferencesControls() {
  return (
    <div className={styles.controls}>
      <LanguageToggle />
      <ThemeSelect />
    </div>
  );
}
