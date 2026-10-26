'use client';

import { useId } from 'react';

import { getStaffMfaSetupMessages } from '@/shared/i18n/get-staff-mfa-setup-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Card } from '@/shared/ui/Card';
import { StatusMessage } from '@/shared/ui/StatusMessage';

import styles from './StaffMfaSetupDetails.module.css';

type StaffMfaSetupDetailsProps = Readonly<{
  qrCode: string;
  secret: string;
}>;

export function StaffMfaSetupDetails({ qrCode, secret }: StaffMfaSetupDetailsProps) {
  const { locale } = usePreferences();
  const messages = getStaffMfaSetupMessages(locale);
  const headingId = useId();
  const keyId = useId();

  const hasQrCode = /^data:image\/svg\+xml(?:;(?:charset=)?utf-8)?(?:;base64)?,[\s\S]+$/i.test(
    qrCode,
  );

  const separatorIndex = qrCode.indexOf(',');
  const qrPayload = qrCode.slice(separatorIndex + 1);

  const imageSource =
    hasQrCode && qrPayload.trimStart().startsWith('<')
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrPayload)}`
      : qrCode;

  const hasSecret = /^[A-Z2-7]+=*$/i.test(secret);

  if (!hasQrCode || !hasSecret) {
    return (
      <StatusMessage title={messages.heading} description={messages.unavailable} tone="error" />
    );
  }

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <Card>
        <h2 id={headingId} className={styles.heading}>
          {messages.heading}
        </h2>

        <p className={styles.description}>{messages.description}</p>

        <div className={styles.qrContainer}>
          {/* The enrollment QR is a private data URI and must not use an image optimizer. */}

          <img
            src={imageSource}
            alt={messages.qrAlt}
            width={256}
            height={256}
            className={styles.qrCode}
            draggable={false}
          />
        </div>

        <details className={styles.manual}>
          <summary>{messages.manualHeading}</summary>

          <p className={styles.description}>{messages.manualDescription}</p>

          <label htmlFor={keyId} className={styles.keyLabel}>
            {messages.keyLabel}
          </label>

          <input
            id={keyId}
            className={styles.key}
            type="text"
            value={secret}
            readOnly
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            dir="ltr"
          />
        </details>

        <p className={styles.privacy}>{messages.privacy}</p>
        <p className={styles.nextStep}>{messages.nextStep}</p>
      </Card>
    </section>
  );
}
