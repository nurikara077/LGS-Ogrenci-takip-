DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_temp.original_plans o FULL JOIN public.weekly_plans p USING(id)
 WHERE to_jsonb(o) IS DISTINCT FROM (to_jsonb(p)-ARRAY['start_date','end_date','created_by_teacher_id','title'])
 OR p.start_date<>p.week_start_date OR p.end_date<>p.week_end_date OR p.created_by_teacher_id<>p.teacher_id)
 THEN RAISE EXCEPTION 'PLAN_DATA_CHANGED'; END IF;
END $$;
