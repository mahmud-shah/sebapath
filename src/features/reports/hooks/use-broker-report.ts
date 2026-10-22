'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { sendBrokerReport } from '../services/send-broker-report';
import type { BrokerReportInput } from '../types/broker-report-input';
import type { ReportFormState } from '../types/report-form-state';
import { getReportErrorKind } from '../utils/get-report-error-kind';

export function useBrokerReport(hospitalId: string) {
  const [state, setState] = useState<ReportFormState>({ status: 'idle' });
  const mounted = useRef(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);

  const submit = useCallback(
    async (input: BrokerReportInput): Promise<void> => {
      if (!mounted.current || request.current !== null || state.status === 'success') {
        return;
      }

      const controller = new AbortController();

      request.current = controller;
      setState({ status: 'submitting' });

      try {
        const reportId = await sendBrokerReport(hospitalId, input, controller.signal);

        if (mounted.current && !controller.signal.aborted) {
          setState({
            status: 'success',
            reportId,
          });
        }
      } catch (error: unknown) {
        if (mounted.current && !controller.signal.aborted) {
          setState({
            status: 'error',
            kind: getReportErrorKind(error),
          });
        }
      } finally {
        if (request.current === controller) {
          request.current = null;
        }
      }
    },
    [hospitalId, state.status],
  );

  return { state, submit };
}
