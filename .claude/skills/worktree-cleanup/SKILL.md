---
name: worktree-cleanup
description: The SAFE procedure for removing a finished LaunchPad git worktree (the wt-* folders and .claude/worktrees/agent-*), using scripts/worktree-remove.py, the only allowed way. Use when Ryan has OK'd removing named worktrees, or for a merged branch's worktree after it is live (live-check). Never on launchpad-main.
---

# Worktree clean-up (one script, no other way)

`scripts/worktree-remove.py` is the **only** way to remove a worktree. Never run `git worktree remove` yourself, and never delete or move a worktree folder (`Remove-Item -Recurse`, `rm -rf`, `rd /s`, `mv`, Explorer). The `worktree_guard.py` hook blocks these.

Why: almost every `wt-*` folder holds `node_modules`, a junction to `HSC Repl\node_modules`. On 2026-10-19 a recursive move, and on 2026-12-22 a manual `git worktree remove`, went through a junction and deleted files.

When: Ryan has OK'd a named list, or the branch is merged and live (`live-check`). Some `wt-*` folders aren't registered worktrees any more (not in `git worktree list`): list those for Ryan and leave them.

One worktree at a time, from the HSC Repl folder:

1. `python "C:/Users/rflem/Documents/LaunchPad/HSC Repl/scripts/worktree-remove.py" "<worktree>" --dry-run`
2. Exit 0: run it again without `--dry-run`. It unlinks every link inside (targets stay), runs `git worktree remove` without `--force`, checks `HSC Repl\node_modules` and keeps the branch.
3. `REFUSED` (exit 1, nothing changed): leave the worktree and report the reason. Do not work round it (no deleting the files it names, unlocking or forcing) unless Ryan says so.
4. `STOPPED` (exit 2): something went wrong part way. Stop, run nothing else on it, and tell Ryan with the output.
5. Note what was removed in `NOW.md` Recent.

It refuses: an unregistered folder, the main checkout, `launchpad-main`, a locked or dirty worktree, HEAD not in `origin/main`, ignored files other than `node_modules`, a running process that names it, and any link from another folder into it. It cannot see a process that only has the folder as its working directory, so close shells and dev servers in it first.
