# Atomic class assignment SQL tests

## Safety boundary

These scripts are destructive test setup and are permitted **only** in a
dedicated, isolated, disposable PostgreSQL database created for synthetic
testing. They create PostgreSQL roles, replace or create test database objects,
install triggers, and insert synthetic records.

**Never run these scripts against Production, staging, or any real Supabase
project.** Do not point them at a database containing real users, students,
tasks, or other application data. The scripts do not configure Supabase
credentials and are not a production migration workflow.

## Requirements

- A fresh, disposable PostgreSQL database.
- `psql` connected directly to that database.
- Permission to create roles, tables, functions, and triggers in this isolated
  database.
- Two independent `psql` sessions for the concurrency races.

Use a local PostgreSQL container or another isolated test instance. Confirm the
database name and connection target before running any script.

## Sequential integration tests

Run these scripts in order, in the same disposable database:

1. `atomic-validation-fixture.sql` — creates the synthetic schema, roles, test
   rows, and rollback trigger.
2. The repository migration
   `../../../supabase/migrations/202610250001_atomic_class_task_assignment.sql`
   — installs the candidate atomic assignment behavior.
3. `atomic-validation-integration.sql` — verifies 19-student assignment,
   defaults, duplicate and overlap rejection, rollback, idempotency,
   class/private conflict behavior, and teacher-resource authorization. It
   also calls the RPC directly to check unassigned/inactive/cross-organization
   resources, wrong class/subject, invalid teachers, and authorization revokes
   before idempotent replay.

From the repository root, for example:

```powershell
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/atomic-assignment/atomic-validation-fixture.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/202610250001_atomic_class_task_assignment.sql
psql "$env:ATOMIC_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/atomic-assignment/atomic-validation-integration.sql
```

`ATOMIC_TEST_DATABASE_URL` must refer only to the disposable synthetic test
database. Do not copy a Production, staging, or Supabase project connection
string into this variable.

## Concurrent request idempotency

After the fixture and migration are installed, use two `psql` sessions against
the same disposable database. Run `atomic-validation-concurrent-request.sql`
in both sessions with the same test payload, starting the sessions close
together. The statement trigger intentionally adds a short delay so concurrent
requests overlap. Verify that only one batch is created and the other request
is replayed.

## Class/private page-conflict races

These scripts also require the fixture and migration. Run each pair against its
matching synthetic class and student rows, using two sessions started close
together:

| First session | Concurrent session | Expected result |
|---|---|---|
| `atomic-validation-class-first-race.sql` | `atomic-validation-private-after-class.sql` | The class batch wins; the overlapping private insert is rejected. |
| `atomic-validation-private-first-race.sql` | `atomic-validation-class-after-private.sql` | The private insert wins; the overlapping class batch is rejected atomically. |

Both statements set the synthetic delay trigger setting. Run each race pair
once per freshly initialized fixture database; the race scripts use fixed
synthetic IDs and are not intended to be rerun against populated test data.

## Cleanup

Discard the entire disposable test database after validation. Do not run these
scripts as cleanup against a shared or persistent database.
