BEGIN;

CREATE INDEX broker_reports_hospital_created_idx
  ON public.broker_reports (hospital_id, created_at DESC);

CREATE FUNCTION public.submit_broker_report(
  p_hospital_id uuid,
  p_category text,
  p_room_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = ''
SET lock_timeout = '3s'
AS $function$
DECLARE
  v_report_id uuid;
  v_now timestamptz;
  v_recent_count bigint;
  v_submission_limit CONSTANT integer := 60;
  v_submission_window CONSTANT interval := interval '1 minute';
BEGIN
  IF p_hospital_id IS NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'INVALID_HOSPITAL_ID';
  END IF;

  IF p_category IS NULL OR p_category NOT IN (
    'broker_solicitation',
    'overcharging',
    'unofficial_payment'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'INVALID_REPORT_CATEGORY';
  END IF;

  PERFORM hospital_id
  FROM public.hospitals
  WHERE hospital_id = p_hospital_id
    AND is_active
  FOR NO KEY UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0002',
      MESSAGE = 'HOSPITAL_NOT_FOUND';
  END IF;

  IF p_room_id IS NOT NULL THEN
    PERFORM room_id
    FROM public.rooms
    WHERE hospital_id = p_hospital_id
      AND room_id = p_room_id
      AND is_active
    FOR SHARE;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING
        ERRCODE = '22023',
        MESSAGE = 'REPORT_ROOM_UNAVAILABLE';
    END IF;
  END IF;

  v_now := pg_catalog.clock_timestamp();

  SELECT count(*)
  INTO v_recent_count
  FROM public.broker_reports
  WHERE hospital_id = p_hospital_id
    AND created_at >= v_now - v_submission_window;

  IF v_recent_count >= v_submission_limit THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0001',
      MESSAGE = 'REPORT_RATE_LIMITED';
  END IF;

  INSERT INTO public.broker_reports AS inserted_report (
    hospital_id,
    room_id,
    category,
    status,
    created_at,
    updated_at
  )
  VALUES (
    p_hospital_id,
    p_room_id,
    p_category,
    'new',
    v_now,
    v_now
  )
  RETURNING inserted_report.report_id INTO v_report_id;

  RETURN v_report_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_broker_report(uuid, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.submit_broker_report(uuid, text, uuid)
  TO service_role;

COMMIT;