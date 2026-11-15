# General class task repair SQL tests

These are synthetic PostgreSQL integration tests. They do not connect to
Supabase staging or Production and contain no real student data.

The application endpoint is `POST /api/admin-class-task-repair`; it requires an
active ADMIN session and is not called by the normal homework UI. Its actions
are `preview`, `propose`, `approve`, and `execute`. Execution requires an
approved plan ID/hash plus `confirmation: "EXECUTE_ONCE"`. The general migration
conditionally revokes the superseded Fenomen-only RPC if that function exists;
the general repair does not depend on the old Fenomen migration.

## Safety boundary

Run only in a dedicated, isolated, disposable PostgreSQL database. The scripts
create roles, tables, triggers, constraints, synthetic users, tasks, and repair
plans. Never use a Production, staging, or shared database URL.

The test demonstrates that:

- The read-only preview reports an atomic class request as complete and does not
  infer repair candidates from unlinked task rows.
- A proposed plan requires a cited, administrator-attested source and a roster
  that matches the active class exactly.
- Proposal, approval, and execution revalidate task coverage, source/topic
  mapping, authorization, page conflicts, and roster state.
- An injected mid-insert failure leaves no inserted task, does not consume the
  plan, and can be recorded separately in the audit log.
- A successful repair consumes the single global lock in the same transaction;
  a surrounding rollback restores the lock and all inserted rows.
- Concurrent executions serialize on that lock. After the first transaction
  commits, the competing plan is rejected and its attempt is audited.
- A successful repair inserts only the listed missing row, verifies full
  roster coverage, preserves existing/completed/soft-deleted rows, and consumes
  the plan. New plans and all executions are rejected after global consumption.
- Re-execution of the consumed plan is rejected without creating duplicates;
  deleted targets are never restored.

## Test order

Run the following scripts in order in the same disposable database:

1. `../atomic-assignment/atomic-validation-fixture.sql`
2. `../../../supabase/migrations/202610250001_atomic_class_task_assignment.sql`
3. `repair-fixture.sql`
4. `../../../supabase/migrations/202611030002_general_class_task_repair.sql`
5. `ALTER TABLE public.tasks DROP COLUMN assigned_date;`
6. `../../../supabase/migrations/20261115093916_fix_general_class_task_repair_assigned_date_compat.sql`
7. `assigned-date-compatibility.sql`
8. `repair-integration.sql`

Step 5 intentionally removes the fixture-only `assigned_date` column before
installing the compatibility migration. This models the Production schema
shape that exposed the preview-function failure. Run it only in the disposable
test database.

From the repository root, for example:

```powershell
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/atomic-assignment/atomic-validation-fixture.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202610250001_atomic_class_task_assignment.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/class-task-repair/repair-fixture.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202611030002_general_class_task_repair.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -c "ALTER TABLE public.tasks DROP COLUMN assigned_date"
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261115093916_fix_general_class_task_repair_assigned_date_compat.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/class-task-repair/assigned-date-compatibility.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/class-task-repair/repair-integration.sql
```

For the legacy-RPC-absent case, run the sequence in a second disposable
database, then run `DROP FUNCTION public.repair_fenomen8b_missing_tasks_atomic(text);`
after step 3 and before step 4. The regular fixture includes a synthetic legacy
RPC so the migration also proves its execution privilege is revoked.

Run the existing `tests/sql/atomic-assignment/atomic-validation-integration.sql`
separately after steps 1 and 2. That test includes 19-student assignment and an
injected mid-batch failure that asserts both task rows and the idempotency
ledger roll back. It is the regression proof for the unchanged normal class
assignment path.

Run `repair-concurrency-integration.sql` in a separate disposable database,
after steps 1-4 above. It uses PostgreSQL's `dblink` extension to open two
loopback-only sessions and verify that the second approved repair blocks until
the first commits, then fails without inserting rows. This script is local
PostgreSQL-only; never run it against Supabase staging or Production.

Discard the database after testing.
