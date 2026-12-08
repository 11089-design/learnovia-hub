REVOKE ALL ON TABLE public.volunteer_contributions, public.impact_certificates FROM anon, PUBLIC, authenticated;
GRANT SELECT, INSERT ON TABLE public.volunteer_contributions TO authenticated;
GRANT SELECT ON TABLE public.impact_certificates TO authenticated;
GRANT ALL ON TABLE public.volunteer_contributions, public.impact_certificates TO service_role;