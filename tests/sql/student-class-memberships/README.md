# Student-class membership SQL tests

These are synthetic PostgreSQL integration tests. They do not connect to
Supabase staging or Production and contain no real student data.

Run only against a fresh, isolated, disposable PostgreSQL database. The test
fixtures create roles, tables, triggers, and synthetic users/tasks.

Run in this order in the same disposable database:

1. `../atomic-assignment/atomic-validation-fixture.sql`
2. `supabase/migrations/202610250001_atomic_class_task_assignment.sql`
3. `../class-task-repair/repair-fixture.sql`
4. `supabase/migrations/202611030002_general_class_task_repair.sql`
5. `membership-fixture.sql`
6. `supabase/migrations/202611140001_student_class_memberships.sql`
7. `supabase/migrations/20261115193130_partial_class_task_recipients.sql`
8. `membership-integration.sql`

From the repository root, for example:

```powershell
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/atomic-assignment/atomic-validation-fixture.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202610250001_atomic_class_task_assignment.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/class-task-repair/repair-fixture.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611030002_general_class_task_repair.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/student-class-memberships/membership-fixture.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611140001_student_class_memberships.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261115193130_partial_class_task_recipients.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/student-class-memberships/membership-integration.sql
```

The integration script proves that legacy join dates remain unknown, new and
changed memberships are recorded, administrators can verify dates with an
audit entry, unknown-date students remain eligible for new atomic class work,
later joiners receive subsequent class work through the normal atomic path,
partial batches contain only selected recipients, recipient and membership
snapshots are preserved, replays are idempotent,
earlier class work is represented as a virtual exemption rather than a fake
task, existing individual tasks are not reclassified as class exemptions, and a
failure after the underlying RPC inserts rows rolls back tasks, the idempotency
ledger, and the batch together.

`ATOMIC_TEST_DATABASE_URL` must refer only to this disposable database. Do not
copy a Production, staging, or Supabase project connection string into it.
Discard the database after testing.
