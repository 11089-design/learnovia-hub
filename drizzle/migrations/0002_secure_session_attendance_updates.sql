REVOKE UPDATE ON public.session_participants FROM authenticated;
GRANT UPDATE (joined_at, left_at, anonymous_name, muted, removed) ON public.session_participants TO authenticated;

CREATE POLICY "Participants and their tutors update safe attendance fields"
  ON public.session_participants FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR private.is_session_tutor(session_id, auth.uid()))
  WITH CHECK (auth.uid() = user_id OR private.is_session_tutor(session_id, auth.uid()));