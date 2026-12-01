ALTER TABLE public.volunteer_contributions
  ADD COLUMN related_session_id uuid REFERENCES public.sessions(id) ON DELETE SET NULL;

ALTER TABLE public.volunteer_contributions
  ADD CONSTRAINT preparation_requires_related_session
  CHECK (activity_kind <> 'preparation' OR related_session_id IS NOT NULL);

CREATE UNIQUE INDEX volunteer_preparation_one_per_session_idx
  ON public.volunteer_contributions (user_id, related_session_id)
  WHERE activity_kind = 'preparation' AND related_session_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_preparation_contribution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.activity_kind = 'preparation' AND NOT EXISTS (
    SELECT 1 FROM public.sessions s
    WHERE s.id = NEW.related_session_id
      AND s.tutor_id = auth.uid()
      AND s.status = 'ended'
  ) THEN
    RAISE EXCEPTION 'Preparation time can only be submitted once for your completed session';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER volunteer_preparation_validate
  BEFORE INSERT ON public.volunteer_contributions
  FOR EACH ROW EXECUTE FUNCTION public.validate_preparation_contribution();
REVOKE ALL ON FUNCTION public.validate_preparation_contribution() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.finish_teaching_session(_session_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_session public.sessions%ROWTYPE;
  v_ended_at timestamptz;
  v_minutes integer;
  v_contribution_id uuid;
  v_learners integer;
  v_subject text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to finish this session';
  END IF;
  SELECT * INTO v_session FROM public.sessions WHERE id = _session_id FOR UPDATE;
  IF NOT FOUND OR v_session.tutor_id <> auth.uid() THEN
    RAISE EXCEPTION 'Only the session tutor can finish this session';
  END IF;
  IF v_session.status IN ('ended', 'cancelled') THEN
    RAISE EXCEPTION 'This session is already closed';
  END IF;
  IF v_session.started_at IS NULL THEN
    RAISE EXCEPTION 'Start the session clock before submitting teaching hours';
  END IF;
  v_ended_at := now();
  v_minutes := FLOOR(EXTRACT(EPOCH FROM (v_ended_at - v_session.started_at)) / 60)::integer;
  IF v_minutes < 1 THEN
    RAISE EXCEPTION 'At least one minute must be recorded before finishing';
  END IF;
  SELECT count(*)::integer INTO v_learners
  FROM public.session_participants
  WHERE session_id = _session_id
    AND role = 'student'
    AND NOT removed
    AND joined_at >= v_session.started_at;
  SELECT COALESCE(c.name, 'General') INTO v_subject
  FROM (SELECT v_session.category_id AS category_id) s
  LEFT JOIN public.categories c ON c.id = s.category_id;
  UPDATE public.sessions SET status = 'ended', ends_at = v_ended_at WHERE id = _session_id;
  INSERT INTO public.volunteer_contributions (
    user_id, activity_kind, title, description, subject, source_session_id,
    started_at, ended_at, requested_hours, claimed_learners
  ) VALUES (
    auth.uid(), 'session', v_session.title,
    COALESCE(v_session.description, 'Completed Learnova teaching session'), v_subject,
    _session_id, v_session.started_at, v_ended_at, v_minutes::numeric / 60, v_learners
  ) RETURNING id INTO v_contribution_id;
  RETURN v_contribution_id;
END;
$$;
REVOKE ALL ON FUNCTION public.finish_teaching_session(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finish_teaching_session(uuid) TO authenticated;