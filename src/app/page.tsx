import { SetupScreen } from '@/features/setup/components/SetupScreen';
import { bn } from '@/shared/i18n/bn';

export default function HomePage() {
  return <SetupScreen messages={bn.setup} />;
}
