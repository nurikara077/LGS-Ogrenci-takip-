CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE TABLE classes(grade_level int,id text,organization_id text);
INSERT INTO classes VALUES(8,'c','a');
CREATE TABLE students(id text PRIMARY KEY, organization_id text,class_id text);
CREATE TABLE teachers(id text PRIMARY KEY, organization_id text);
CREATE TABLE subjects(id text PRIMARY KEY, organization_id text);
INSERT INTO students VALUES('s','a','c');
INSERT INTO teachers VALUES('t','a'),('x','b');
INSERT INTO subjects VALUES('math','a');
CREATE TABLE weekly_plans(id text PRIMARY KEY, organization_id text NOT NULL, student_id text NOT NULL,
 teacher_id text REFERENCES teachers(id) ON DELETE SET NULL, week_start_date date NOT NULL, week_end_date date,status text DEFAULT 'ACTIVE',
 created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
INSERT INTO weekly_plans VALUES('p','a','s','t','2026-12-21','2026-12-27','ACTIVE','2026-12-01','2026-12-02');
CREATE FUNCTION stamp() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at:=now(); RETURN NEW; END $$;
CREATE TRIGGER weekly_plans_set_updated_at BEFORE UPDATE ON weekly_plans FOR EACH ROW EXECUTE FUNCTION stamp();
CREATE TABLE tasks(id text PRIMARY KEY,organization_id text,student_id text,weekly_plan_id text,task_type text,
 verification_status text,start_page int,end_page int);
INSERT INTO tasks VALUES('h','a','s','p','PAGE_TARGET',NULL,84,100);
CREATE TABLE study_records(id text PRIMARY KEY,organization_id text,student_id text,task_id text,
 start_page int,end_page int,is_deleted boolean DEFAULT false);
INSERT INTO study_records VALUES('r','a','s','h',84,86,false);
