-- Deeday Neon PostgreSQL Schema (Idempotent)
-- Run this script in the Neon SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. Users table
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Birthdays table
CREATE TABLE IF NOT EXISTS public.birthdays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  relationship TEXT NOT NULL CHECK (char_length(relationship) BETWEEN 1 AND 60),
  birth_month INT NOT NULL CHECK (birth_month BETWEEN 1 AND 12),
  birth_day INT NOT NULL CHECK (birth_day BETWEEN 1 AND 31),
  birth_year INT NULL CHECK (birth_year IS NULL OR (birth_year BETWEEN 1850 AND 2100)),
  tags TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1000),
  gift_ideas TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_birthdays_user_id ON public.birthdays(user_id);

DROP TRIGGER IF EXISTS trg_birthdays_updated_at ON public.birthdays;
CREATE TRIGGER trg_birthdays_updated_at
  BEFORE UPDATE ON public.birthdays
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 3. User preferences table
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Manila',
  leap_day_policy TEXT NOT NULL DEFAULT 'feb28' CHECK (leap_day_policy IN ('feb28', 'mar1')),
  reminder_offsets INT[] NOT NULL DEFAULT '{7,1,0}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
