-- 036. Preserve both private RPC signatures, grants and existing visibility rules.
DO $weekly$
DECLARE
  teacher regprocedure := 'education_private.teacher_weekly_preview(text,text,public.education_level,text,date)';
  pupil regprocedure := 'education_private.student_portal_snapshot(text,text,public.education_level)';
  src text;
  patched text;
BEGIN
  IF (SELECT md5(replace(prosrc, chr(13), '')) FROM pg_proc WHERE oid=teacher) <> '93879001dbe593f38e04b66286673085'
     OR (SELECT md5(replace(prosrc, chr(13), '')) FROM pg_proc WHERE oid=pupil) <> '9fbb4125d7567bdd140f0375bea12ed2'
  THEN RAISE EXCEPTION 'Unexpected weekly function revision'; END IF;

  src := pg_get_functiondef(teacher);
  patched := replace(src,
    $old$SELECT * FROM education_private.portal_visible_homework(o,a,l) WHERE student_id=p_student AND task_date BETWEEN p_start AND p_start+6$old$,
    $new$
    SELECT h.*, t.control_date
    FROM education_private.portal_visible_homework(o,a,l) h
    JOIN public.tasks t ON t.id=h.task_id AND t.organization_id=o
      AND t.education_level=l AND t.student_id=h.student_id
    WHERE h.student_id=p_student AND h.task_date<=p_start+6 AND (
      h.task_date>=p_start
      OR (h.start_page>0 AND h.end_page>0 AND h.due_date>=p_start
          AND (t.control_date IS NULL OR t.control_date<h.task_date OR t.control_date>=p_start))
      OR t.control_date BETWEEN p_start AND p_start+6
    )$new$);
  IF patched=src THEN RAISE EXCEPTION 'Missing week filter'; END IF;
  src := replace(patched, $old$'dueDate',due_date$old$, $new$'dueDate',due_date,'controlDate',control_date$new$);
  IF src=patched THEN RAISE EXCEPTION 'Missing teacher dates'; END IF;
  EXECUTE src;

  src := pg_get_functiondef(pupil);
  patched := replace(src, $old$'taskDate',t.task_date$old$, $new$'taskDate',t.task_date,'controlDate',t.control_date$new$);
  IF patched=src THEN RAISE EXCEPTION 'Missing student dates'; END IF;
  EXECUTE patched;
END
$weekly$;
