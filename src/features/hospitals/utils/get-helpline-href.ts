import { contactsConfig } from '@/shared/config/contacts';

import type { PublicHospital } from '../types/public-hospital';

type HelplineInput = Pick<PublicHospital, 'helpline' | 'helpline_verified_at' | 'is_demo'>;

export function getHelplineHref(hospital: HelplineInput | null): string | null {
  if (
    hospital === null ||
    hospital.is_demo ||
    hospital.helpline === null ||
    hospital.helpline_verified_at === null ||
    !Number.isFinite(Date.parse(hospital.helpline_verified_at))
  ) {
    return null;
  }

  const phone = hospital.helpline.trim();

  if (!/^[+\d()\s-]+$/.test(phone)) {
    return null;
  }

  const normalized = phone.replace(/[()\s-]/g, '');

  if (!/^\+?\d+$/.test(normalized)) {
    return null;
  }

  const digits = normalized.replace(/^\+/, '');

  if (
    digits.length < contactsConfig.minPhoneDigits ||
    digits.length > contactsConfig.maxPhoneDigits
  ) {
    return null;
  }

  return `tel:${normalized}`;
}
