# GitHub Copilot instructions

## Project
- This is a TypeScript application using React, Vite, Express, and Supabase.
- The frontend is under `src/`; server-side API routes and helpers are under `api/`.
- The repository layer and its interfaces are under `src/repositories/`.

## Working in this repository
- Follow the existing patterns and keep changes narrowly scoped.
- Preserve the Supabase-backed production data flow. `LOCAL_STORAGE` is for explicit offline/demo use only.
- Keep credentials and secrets server-side. Never expose service-role keys, session secrets, or admin credentials through frontend code or `VITE_` variables.
- Keep user-facing text in Turkish and follow the existing UI conventions.
- Add or update focused Vitest tests for behavioral changes. Do not weaken existing contract or security tests.
- Avoid reintroducing retired Google Sheets / Apps Script data paths.
- Do not reformat or overwrite unrelated user changes.

## Validation
- Run `npm test` for tests, `npm run lint` for TypeScript checks, and `npm run build` for production builds as appropriate to the change.
- Prefer the smallest relevant validation command and report any command that could not be run.
