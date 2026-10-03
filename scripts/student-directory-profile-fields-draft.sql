BEGIN;

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS parent_phone text,
  ADD COLUMN IF NOT EXISTS notes text;

COMMIT;
