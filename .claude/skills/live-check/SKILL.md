---
name: live-check
description: After any push to main (merge or self-merge), confirm it really went live - wait for CI, rerun a flaky failure, confirm Pages deployed that commit, move the HSC Repl folder, record the result. Use right after the push, before telling Ryan anything is live.
---

# After-merge live check

Run only after a push to main that already had its OK. This skill never gives permission to push.

1. In the background (one command), with `SHA` = the pushed commit's first 8 characters:
   - find the CI run: `gh run list --branch main --workflow CI --limit 5 --json databaseId,headSha` (match `headSha`), then `gh run watch <id> --exit-status`;
   - when green, poll `gh run list --workflow "Deploy to GitHub Pages" --limit 4 --json headSha,status,conclusion` until the non-`skipped` run for `SHA` is `completed`.
2. In the HSC Repl folder, as two separate bare commands: `git fetch -q`, then `git merge --ff-only origin/main`.
3. If CI is red: tell Ryan in one line that it is NOT live (the site is unchanged). Read `gh run view <id> --log-failed`; look for "Unhandled Errors" as well as failing tests (all tests can pass and the run still exit 1).
   - Cause clearly unrelated to the change (flaky test, runner trouble): `gh run rerun <id> --failed` once, add a task row for the flake, watch again.
   - Anything else, or red twice: stop and fix on a branch. Do not force or bypass anything.
4. Only when CI is green and the deploy for `SHA` is `success`:
   - close the handoff, `TASK done <row> "Live <date>: SHA on main, CI + Pages green"`;
   - add a line to `.claude/stability-budget.md` if not checked on real devices; update `NOW.md`;
   - post one line: what is live, the commit, what was not tried. Parent-visible: update `HSC Hub\Specs\Parent Features.md`.
5. Then, if the merged branch has its own worktree, remove it with the script only (see `worktree-cleanup`): `python "C:/Users/rflem/Documents/LaunchPad/HSC Repl/scripts/worktree-remove.py" "<worktree>"`. If it refuses or stops, leave the folder and report the reason in one line. Never remove it any other way. Ryan approved this on 22 Dec for a merged branch's worktree, through the script only, without asking.
