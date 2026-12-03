'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { appConfig } from '@/shared/config/app';
import { getReportMessages } from '@/shared/i18n/get-report-messages';
import { getStaffReportsMessages } from '@/shared/i18n/get-staff-reports-messages';
import { usePreferences } from '@/shared/preferences/hooks/use-preferences';
import { Button } from '@/shared/ui/Button';

import { fetchStaffReports } from '../services/fetch-staff-reports';
import { sendStaffReportStatus } from '../services/send-staff-report-status';
import type {
  ReportStatus,
  StaffReport,
  StaffReportChangeResult,
  StaffReportsData,
  StaffReportsResult,
} from '../types/staff-reports';
import { reportStatuses } from '../utils/staff-report.schema';
import styles from './StaffReportList.module.css';

type Props = Readonly<{
  userId: string;
  hospitalId: string;
  onCheckState: () => void;
}>;

type Messages = ReturnType<typeof getStaffReportsMessages>;

type Feedback = keyof Messages;

type Counts = StaffReportsData['counts'];

type ListState =
  | Readonly<{ status: 'loading' }>
  | Exclude<StaffReportsResult, { status: 'resolved' }>
  | Readonly<{
      status: 'resolved';
      reports: readonly StaffReport[];
      hasMore: boolean;
    }>;

const accessStatuses: ReadonlySet<string> = new Set([
  'signed-out',
  'mfa-required',
  'account-unavailable',
  'forbidden',
]);

const emptyMessages = {
  new: 'emptyNew',
  reviewed: 'emptyReviewed',
  closed: 'emptyClosed',
} as const satisfies Record<ReportStatus, Feedback>;

const savedMessages = {
  new: 'savedNew',
  reviewed: 'savedReviewed',
  closed: 'savedClosed',
} as const satisfies Record<ReportStatus, Feedback>;

const actions = {
  new: [
    ['reviewed', 'markReviewed'],
    ['closed', 'close'],
  ],
  reviewed: [
    ['closed', 'close'],
    ['new', 'reopen'],
  ],
  closed: [['new', 'reopen']],
} as const satisfies Record<ReportStatus, ReadonlyArray<readonly [ReportStatus, Feedback]>>;

export function StaffReportList({ userId, hospitalId, onCheckState }: Props) {
  const { locale } = usePreferences();
  const messages = getStaffReportsMessages(locale);
  const id = useId();
  const filterButtons = useRef(new Map<ReportStatus, HTMLButtonElement>());
  const [selected, setSelected] = useState<ReportStatus>('new');
  const [reload, setReload] = useState<Readonly<{ attempt: number; notice: Feedback | null }>>({
    attempt: 0,
    notice: null,
  });
  const [counts, setCounts] = useState<Counts | null>(null);
  const number = new Intl.NumberFormat(locale);

  return (
    <section className={styles.section} aria-labelledby={`${id}-heading`}>
      <h4 id={`${id}-heading`} className={styles.heading}>
        {messages.heading}
      </h4>

      <p className={styles.hint}>{messages.description}</p>

      <div role="group" aria-label={messages.filters} className={styles.filters}>
        {reportStatuses.map((status) => (
          <Button
            key={status}
            variant={status === selected ? 'primary' : 'secondary'}
            aria-pressed={status === selected}
            ref={(node) => {
              if (node) {
                filterButtons.current.set(status, node);
              } else {
                filterButtons.current.delete(status);
              }
            }}
            onClick={() => {
              if (status !== selected) {
                setSelected(status);
                setReload((current) => ({ attempt: current.attempt + 1, notice: null }));
              }
            }}
          >
            {messages[status]}
            {counts === null ? null : ` (${number.format(counts[status])})`}
          </Button>
        ))}
      </div>

      <ReportListContent
        key={`${userId}:${hospitalId}:${selected}:${reload.attempt}`}
        userId={userId}
        hospitalId={hospitalId}
        status={selected}
        notice={reload.notice}
        onCheckState={onCheckState}
        onCounts={setCounts}
        onReload={(notice) => {
          setReload((current) => ({ attempt: current.attempt + 1, notice }));
          filterButtons.current.get(selected)?.focus();
        }}
      />
    </section>
  );
}

function ReportListContent({
  userId,
  hospitalId,
  status,
  notice,
  onCheckState,
  onCounts,
  onReload,
}: Props &
  Readonly<{
    status: ReportStatus;
    notice: Feedback | null;
    onCounts: (counts: Counts) => void;
    onReload: (notice: Feedback | null) => void;
  }>) {
  const { locale } = usePreferences();
  const messages = getStaffReportsMessages(locale);
  const categories = getReportMessages(locale).categories;
  const placeNames = getReportMessages(locale).places;
  const mounted = useRef(false);
  const working = useRef(false);
  const moreRequest = useRef<AbortController | null>(null);

  const [state, setState] = useState<ListState>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(notice);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      moreRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      let result: StaffReportsResult;

      try {
        result = await fetchStaffReports(
          userId,
          { hospitalId, status, before: null },
          controller.signal,
        );
      } catch {
        result = { status: 'unavailable' };
      }

      if (!active || controller.signal.aborted) {
        return;
      }

      if (result.status === 'resolved') {
        onCounts(result.data.counts);
        setState({
          status: 'resolved',
          reports: result.data.reports,
          hasMore: result.data.has_more,
        });
      } else {
        setState(result);
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [userId, hospitalId, status, onCounts]);

  const reports = state.status === 'resolved' ? state.reports : [];
  const dateTime = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: appConfig.timezone,
  });

  async function loadMore() {
    const last = reports.at(-1);

    if (working.current || state.status !== 'resolved' || last === undefined) {
      return;
    }

    const controller = new AbortController();

    working.current = true;
    moreRequest.current = controller;
    setBusy(true);
    setFeedback('loadingMore');

    let result: StaffReportsResult;

    try {
      result = await fetchStaffReports(
        userId,
        {
          hospitalId,
          status,
          before: { createdAt: last.created_at, reportId: last.report_id },
        },
        controller.signal,
      );
    } catch {
      result = { status: 'unavailable' };
    }

    if (!mounted.current) {
      return;
    }

    working.current = false;
    moreRequest.current = null;
    setBusy(false);

    if (result.status === 'resolved') {
      const page = result.data;

      onCounts(page.counts);
      setFeedback(null);
      setState((current) =>
        current.status === 'resolved'
          ? {
              status: 'resolved',
              reports: [...current.reports, ...page.reports],
              hasMore: page.has_more,
            }
          : current,
      );
      return;
    }

    if (accessStatuses.has(result.status)) {
      onCheckState();
      setFeedback(result.status);
      return;
    }

    setFeedback(result.status === 'hospital-not-found' ? result.status : 'moreUnavailable');
  }

  async function change(report: StaffReport, next: ReportStatus) {
    if (working.current) {
      return;
    }

    working.current = true;
    setBusy(true);
    setFeedback('saving');

    let result: StaffReportChangeResult;

    try {
      result = await sendStaffReportStatus({
        hospitalId,
        reportId: report.report_id,
        status: next,
        expectedRevision: report.revision,
      });
    } catch {
      result = { status: 'outcome-unknown' };
    }

    if (!mounted.current) {
      return;
    }

    working.current = false;
    setBusy(false);

    switch (result.status) {
      case 'saved':
        onReload(savedMessages[next]);
        return;
      case 'conflict':
      case 'report-not-found':
        onReload('conflict');
        return;
      case 'outcome-unknown':
        onReload('outcome-unknown');
        return;
      case 'revision-limit':
        setFeedback(result.status);
        return;
      case 'invalid':
      case 'unavailable':
        setFeedback('saveUnavailable');
        return;
      default:
        onCheckState();
        setFeedback(result.status);
    }
  }

  const statusText =
    state.status === 'loading'
      ? messages.loading
      : state.status === 'resolved'
        ? feedback === null
          ? reports.length === 0
            ? messages[emptyMessages[status]]
            : ''
          : messages[feedback]
        : messages[state.status];

  return (
    <div aria-busy={state.status === 'loading' || busy}>
      <p role="status" aria-live="polite" aria-atomic="true" className={styles.feedback}>
        {statusText}
      </p>

      {reports.length > 0 ? (
        <ul className={styles.list}>
          {reports.map((report) => {
            const category = categories[report.category];
            const received = dateTime.format(new Date(report.created_at));
            const roomName = locale === 'bn' ? report.room_name_bn : report.room_name_en;
            const place = report.place === null ? null : placeNames[report.place];

            return (
              <li key={report.report_id} className={styles.report}>
                <p className={styles.category}>{category}</p>

                <dl className={styles.details}>
                  <dt>{messages.received}</dt>
                  <dd>{received}</dd>
                  <dt>{messages.place}</dt>
                  <dd>{roomName ?? place ?? messages.noPlace}</dd>
                  {report.room_number === null ? null : (
                    <>
                      <dt>{messages.roomNumber}</dt>
                      <dd>
                        <bdi>{report.room_number}</bdi>
                      </dd>
                    </>
                  )}
                  <dt>{messages.reference}</dt>
                  <dd>
                    <bdi className={styles.reference}>{report.report_id}</bdi>
                  </dd>
                </dl>

                <div className={styles.actions}>
                  {actions[report.status].map(([next, label]) => (
                    <Button
                      key={next}
                      variant="secondary"
                      disabled={busy}
                      aria-label={`${messages[label]}: ${category}, ${received}`}
                      onClick={() => void change(report, next)}
                    >
                      {messages[label]}
                    </Button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {state.status === 'resolved' && state.hasMore ? (
        <div className={styles.actions}>
          <Button variant="secondary" disabled={busy} onClick={() => void loadMore()}>
            {messages.showMore}
          </Button>
        </div>
      ) : null}

      {state.status === 'unavailable' || state.status === 'invalid' ? (
        <Button variant="secondary" onClick={() => onReload(null)}>
          {messages.retry}
        </Button>
      ) : null}

      {state.status === 'hospital-not-found' ? (
        <Button variant="secondary" onClick={() => onReload(null)}>
          {messages.reload}
        </Button>
      ) : null}

      {state.status !== 'loading' && accessStatuses.has(state.status) ? (
        <Button variant="secondary" onClick={onCheckState}>
          {messages.checkAccess}
        </Button>
      ) : null}
    </div>
  );
}
