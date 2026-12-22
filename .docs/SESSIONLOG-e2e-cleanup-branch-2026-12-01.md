# Session log: e2e cleanup moved to its own branch (2026-12-01)

## Done

- The cleanup work from the session "Clear e2e test data in prod and fix teardown" sat uncommitted on `design/v2-add-flows` (PR #22). That session was idle, so it was safe to move.
- None of PR #22's six commits touch `tests/e2e/`, `supabase/` or `docs/pos/`, so the new branch `chore/e2e-test-data-cleanup` starts from `origin/main`. Moved with stash → switch → pop, no conflicts.
- Reviewed the diff before committing. The migration only adds a branch that lets `service_role` delete ZZTEST rows with no money. No secrets appear in the diff.
- No migration after `20261009090327` redefines `ucom_cash_guard_source`, so the copied body is the latest in the repo.
- Committed `518b1d0`, pushed, opened Draft PR #23 (Thai body).

## Not done / not verified

- pgTAP: there is no Docker or Supabase CLI locally. CI run 46581258447 was still in progress when this log was written.
- The migration is not applied to production. That is R0, done by hand under ADR 0008. Dump the production `prosrc` and compare it first.
- Teardown has not been run against production. The ZZTEST leftovers are still there.
- `.claude/` and `.mcp.json` remain untracked and were left alone.

## Notes

- The checkout is now on `chore/e2e-test-data-cleanup`. Switch back to `design/v2-add-flows` for PR #22 work.
- Teardown's sf_orders pattern widened to `%TEST-SF%`. A real order number containing that text would also be deleted.
