CREATE FUNCTION public.test_delay_batch_statement()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF current_setting('test.delay_batch', true) = 'on' THEN
    PERFORM pg_sleep(3);
  END IF;
  RETURN NULL;
END
$function$;
CREATE TRIGGER test_delay_batch_statement
AFTER INSERT ON public.tasks
FOR EACH STATEMENT EXECUTE FUNCTION public.test_delay_batch_statement();
