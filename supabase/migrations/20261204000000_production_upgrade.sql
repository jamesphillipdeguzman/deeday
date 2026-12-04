/*
  # Production Upgrade Migration for Deeday

  1. Safely extend `family_members` without dropping existing rows:
     - Backfill `birth_month`, `birth_day`, `birth_year` from `birthdate`
     - Make `birthdate` nullable for optional-birth-year entries
     - Add `tags`, `notes`, `gift_ideas`, `updated_at`
     - Add `CHECK` constraints for calendar bounds and field lengths
     - Enable `REPLICA IDENTITY FULL` and `updated_at` trigger
  2. Create `user_preferences` with RLS & `updated_at` trigger
  3. Create `reminder_logs` with idempotency unique key & RLS
*/

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Extend family_members safely
ALTER TABLE public.family_members
  ADD COLUMN IF NOT EXISTS birth_month integer,
  ADD COLUMN IF NOT EXISTS birth_day integer,
  ADD COLUMN IF NOT EXISTS birth_year integer,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS gift_ideas text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Backfill from existing birthdate column where needed
UPDATE public.family_members
SET
  birth_month = COALESCE(birth_month, EXTRACT(MONTH FROM birthdate)::integer),
  birth_day = COALESCE(birth_day, EXTRACT(DAY FROM birthdate)::integer),
  birth_year = COALESCE(birth_year, EXTRACT(YEAR FROM birthdate)::integer)
WHERE birthdate IS NOT NULL
  AND (birth_month IS NULL OR birth_day IS NULL);

-- Allow optional birth year (birthdate can be null when birth_year is omitted)
ALTER TABLE public.family_members
  ALTER COLUMN birthdate DROP NOT NULL,
  ALTER COLUMN birth_month SET NOT NULL,
  ALTER COLUMN birth_day SET NOT NULL;

-- Add CHECK constraints safely
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'family_members_birth_month_check'
  ) THEN
    ALTER TABLE public.family_members
      ADD CONSTRAINT family_members_birth_month_check CHECK (birth_month BETWEEN 1 AND 12);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'family_members_birth_day_check'
  ) THEN
    ALTER TABLE public.family_members
      ADD CONSTRAINT family_members_birth_day_check CHECK (birth_day BETWEEN 1 AND 31);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'family_members_birth_year_check'
  ) THEN
    ALTER TABLE public.family_members
      ADD CONSTRAINT family_members_birth_year_check CHECK (
        birth_year IS NULL OR (birth_year BETWEEN 1850 AND 2100)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'family_members_name_length_check'
  ) THEN
    ALTER TABLE public.family_members
      ADD CONSTRAINT family_members_name_length_check CHECK (char_length(name) BETWEEN 1 AND 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'family_members_relationship_length_check'
  ) THEN
    ALTER TABLE public.family_members
      ADD CONSTRAINT family_members_relationship_length_check CHECK (char_length(relationship) BETWEEN 1 AND 60);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'family_members_notes_length_check'
  ) THEN
    ALTER TABLE public.family_members
      ADD CONSTRAINT family_members_notes_length_check CHECK (char_length(notes) <= 1000);
  END IF;
END $$;

ALTER TABLE public.family_members REPLICA IDENTITY FULL;

DROP TRIGGER IF EXISTS trg_family_members_updated_at ON public.family_members;
CREATE TRIGGER trg_family_members_updated_at
  BEFORE UPDATE ON public.family_members
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_family_members_user_id ON public.family_members (user_id);

-- 2. User preferences table
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'UTC',
  leap_day_policy text NOT NULL DEFAULT 'feb28' CHECK (leap_day_policy IN ('feb28', 'mar1')),
  reminder_offsets integer[] NOT NULL DEFAULT '{30,7,1,0}',
  browser_notifications_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read their own preferences" ON public.user_preferences;
CREATE POLICY "Users can read their own preferences"
  ON public.user_preferences FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own preferences" ON public.user_preferences;
CREATE POLICY "Users can insert their own preferences"
  ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own preferences" ON public.user_preferences;
CREATE POLICY "Users can update their own preferences"
  ON public.user_preferences FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. Reminder logs for idempotency
CREATE TABLE IF NOT EXISTS public.reminder_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  member_id uuid REFERENCES public.family_members ON DELETE CASCADE NOT NULL,
  idempotency_key text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key)
);

ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read their own reminder logs" ON public.reminder_logs;
CREATE POLICY "Users can read their own reminder logs"
  ON public.reminder_logs FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own reminder logs" ON public.reminder_logs;
CREATE POLICY "Users can insert their own reminder logs"
  ON public.reminder_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
