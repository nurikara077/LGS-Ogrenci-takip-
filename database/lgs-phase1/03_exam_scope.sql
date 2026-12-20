CREATE TYPE public.education_level AS ENUM ('MIDDLE_SCHOOL','HIGH_SCHOOL');
ALTER TABLE public.students ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.subjects ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
ALTER TABLE public.tasks ADD education_level public.education_level NOT NULL DEFAULT 'MIDDLE_SCHOOL' CHECK (education_level='MIDDLE_SCHOOL');
