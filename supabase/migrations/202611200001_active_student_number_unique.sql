CREATE UNIQUE INDEX IF NOT EXISTS students_active_org_student_number_unique
  ON public.students (organization_id, lower(btrim(student_number)))
  WHERE is_active = TRUE
    AND student_number IS NOT NULL
    AND btrim(student_number) <> '';
