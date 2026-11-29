-- Phase 3: Pilot program
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pilot_requested_at timestamptz NULL;

CREATE TABLE IF NOT EXISTS public.pilot_access (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'pro',
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NULL,
  note text NULL
);

ALTER TABLE public.pilot_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "pilot_access_owner_read" ON public.pilot_access
  FOR SELECT USING (auth.uid() = user_id);

-- Only service_role can write (manual grants by Ivan)
-- No INSERT/UPDATE/DELETE policy for authenticated users

-- Effective plan logic note: paid subscription always wins over pilot.
-- Manual grant example:
-- INSERT INTO public.pilot_access (user_id, note) VALUES ('<uuid>', 'Pilot approved 2026-11-28');