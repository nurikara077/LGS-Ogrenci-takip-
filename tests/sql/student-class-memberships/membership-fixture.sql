INSERT INTO public.classes (id, organization_id, is_active)
VALUES ('class-membership', 'org-test', true),
       ('class-membership-next', 'org-test', true),
       ('class-membership-fail', 'org-test', true);

INSERT INTO public.teacher_class_relations (
  id, teacher_id, organization_id, class_id, subject_id, is_active
)
VALUES ('relation-membership', 'teacher-test', 'org-test', 'class-membership', 'subject-test', true),
       ('relation-membership-next', 'teacher-test', 'org-test', 'class-membership-next', 'subject-test', true),
       ('relation-membership-fail', 'teacher-test', 'org-test', 'class-membership-fail', 'subject-test', true);

INSERT INTO public.class_resource_assignments (organization_id, class_id, resource_id, is_active)
VALUES ('org-test', 'class-membership', 'resource-test', true),
       ('org-test', 'class-membership-next', 'resource-test', true),
       ('org-test', 'class-membership-fail', 'resource-test', true);

INSERT INTO public.users (id, organization_id, role, is_active)
VALUES ('account-membership-legacy', 'org-test', 'STUDENT', true),
       ('account-membership-fail-1', 'org-test', 'STUDENT', true),
       ('account-membership-fail-2', 'org-test', 'STUDENT', true);

INSERT INTO public.students (id, organization_id, user_id, class_id, is_active)
VALUES ('student-membership-legacy', 'org-test', 'account-membership-legacy', 'class-membership', true),
       ('student-membership-fail-1', 'org-test', 'account-membership-fail-1', 'class-membership-fail', true),
       ('student-membership-fail-2', 'org-test', 'account-membership-fail-2', 'class-membership-fail', true);
