-- 191. Apply the same eligibility rules to option reads and transactional writes.
CREATE OR REPLACE FUNCTION education_private.portal_assignment_recipients(o text,a text,l public.education_level,p jsonb)
RETURNS TABLE(student_id text,student_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT DISTINCT x.student_id,x.student_name
 FROM education_private.portal_homework_targets(o,a,l) x
 JOIN public.students s ON s.id=x.student_id AND s.organization_id=o AND s.education_level=l AND s.is_active
 WHERE x.teacher_id=p->>'teacherId' AND x.subject_id=p->>'subjectId'
 AND (
   (p->>'recipientType'='STUDENT' AND x.student_id=p->>'recipientId'
    AND EXISTS (
      SELECT FROM public.teacher_student_relations tr
      WHERE tr.organization_id=o AND tr.education_level=l AND tr.is_active
        AND tr.teacher_id=x.teacher_id AND tr.student_id=x.student_id AND tr.relation_type='PRIVATE_TUTOR'
    ))
   OR
   (p->>'recipientType'='CLASS' AND s.class_id=p->>'recipientId'
    AND EXISTS (
      SELECT FROM public.teacher_class_relations cr
      WHERE cr.organization_id=o AND cr.education_level=l AND cr.is_active
        AND cr.class_id=s.class_id AND cr.teacher_id=x.teacher_id AND cr.subject_id=x.subject_id
    ))
 )
$$;
