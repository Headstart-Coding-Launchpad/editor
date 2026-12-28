"""Remove one finished git worktree without following its links. The only way to remove a LaunchPad worktree.

Usage: python scripts/worktree-remove.py <worktree path> [--dry-run]

Exit codes: 0 removed (or the dry run passed), 1 refused (nothing changed), 2 stopped part way (read the output).

The repo is the one this script sits in. It never passes --force to git, never prunes and keeps the branch.
"""

import json
import os
import stat
import subprocess
import sys

NEVER = "launchpad-main"


class Refused(Exception):
    """A check failed before anything changed."""


class Stopped(Exception):
    """Something was wrong after the removal had started."""


def plain(path):
    """A path without the Windows long-path prefix."""
    path = str(path)
    if path.startswith("\\\\?\\UNC\\"):
        return "\\\\" + path[8:]
    if path.startswith("\\\\?\\"):
        return path[4:]
    return path


def norm(path):
    return os.path.normcase(os.path.normpath(os.path.abspath(plain(path))))


def long_path(path):
    path = os.path.abspath(path)
    if os.name == "nt" and not path.startswith("\\\\"):
        return "\\\\?\\" + path
    return path


def under(path, root):
    """path is root or inside it. Both already normalised."""
    return path == root or path.startswith(root.rstrip(os.sep) + os.sep)


def is_junction(path):
    check = getattr(os.path, "isjunction", None)
    if check:
        return check(path)
    try:
        st = os.lstat(path)
    except OSError:
        return False
    return getattr(st, "st_reparse_tag", 0) == getattr(stat, "IO_REPARSE_TAG_MOUNT_POINT", -1)


def is_link(path):
    return os.path.islink(path) or is_junction(path)


def scan(root):
    """(links, problems) for everything under root. Never enters a link."""
    links, problems, stack = [], [], [long_path(root)]
    while stack:
        folder = stack.pop()
        try:
            with os.scandir(folder) as entries:
                for entry in entries:
                    if entry.is_symlink() or is_junction(entry.path):
                        links.append(plain(entry.path))
                    elif entry.is_dir(follow_symlinks=False):
                        attributes = getattr(entry.stat(follow_symlinks=False), "st_file_attributes", 0)
                        if attributes & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400):
                            problems.append(f"unknown kind of link: {plain(entry.path)}")
                        else:
                            stack.append(entry.path)
        except FileNotFoundError:
            continue  # gone while we were looking
        except OSError as error:
            problems.append(f"{plain(folder)}: {error.strerror or error}")
    return sorted(links), problems


def link_target(link):
    target = plain(os.readlink(link))
    if not os.path.isabs(target):
        target = os.path.join(os.path.dirname(link), target)
    return norm(target)


def git(cwd, *args):
    result = subprocess.run(
        ["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace"
    )
    return result.returncode, result.stdout, result.stderr.strip()


def git_ok(cwd, *args):
    code, out, err = git(cwd, *args)
    if code:
        raise Refused(f"git {' '.join(args)} failed: {err}")
    return out


def worktrees(repo):
    """[(path, locked)] as git lists them. The first one is the main checkout."""
    found = []
    for line in git_ok(repo, "worktree", "list", "--porcelain").splitlines():
        if line.startswith("worktree "):
            found.append([norm(line[9:]), False])
        elif line == "locked" or line.startswith("locked "):
            found[-1][1] = True
    return [tuple(item) for item in found]


def node_modules_state(main):
    """The number of top entries in the main checkout's node_modules, or why it is not sound."""
    folder = os.path.join(main, "node_modules")
    if not os.path.isdir(folder):
        raise ValueError(f"{folder} is missing")
    if not os.path.isdir(os.path.join(folder, ".bin")):
        raise ValueError(f"{folder}\\.bin is missing")
    if not os.path.isfile(os.path.join(folder, ".package-lock.json")):
        raise ValueError(f"{folder}\\.package-lock.json is missing")
    return len(os.listdir(folder))


def processes():
    """[(pid, parent pid, command line)] of everything running."""
    if os.name == "nt":
        command = (
            "[Console]::OutputEncoding = [Text.Encoding]::UTF8; "
            "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CommandLine "
            "| ConvertTo-Json -Compress"
        )
        result = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", command],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if result.returncode or not result.stdout.strip():
            raise Refused("could not list running processes: " + result.stderr.strip()[:200])
        rows = json.loads(result.stdout)
        rows = rows if isinstance(rows, list) else [rows]
        return [(r["ProcessId"], r["ParentProcessId"], r["CommandLine"] or "") for r in rows]
    result = subprocess.run(["ps", "-eo", "pid=,ppid=,args="], capture_output=True, text=True)
    if result.returncode:
        raise Refused("could not list running processes")
    rows = [line.split(None, 2) for line in result.stdout.splitlines()]
    return [(int(r[0]), int(r[1]), r[2] if len(r) > 2 else "") for r in rows]


def names_path(command_line, path):
    """Whether a command line mentions path (or something inside it), in any slash style."""

    def flat(text):
        text = text.lower().replace("\\", "/")
        while "//" in text:
            text = text.replace("//", "/")
        return text

    line, wanted = flat(command_line), flat(path).rstrip("/")
    forms = [wanted]
    if len(wanted) > 2 and wanted[1] == ":":
        forms.append("/" + wanted[0] + wanted[2:])  # Git Bash: /c/Users/...
    for form in forms:
        start = line.find(form)
        while start != -1:
            after = line[start + len(form) : start + len(form) + 1]
            # wt-a must not match wt-a-2
            if not after or not (after.isalnum() or after in "-_."):
                return True
            start = line.find(form, start + 1)
    return False


def users_of(path, running):
    """Processes that name path, leaving out this one, its parents and the shell that launched this script."""
    parents = {pid: parent for pid, parent, _ in running}
    mine, pid = set(), os.getpid()
    while pid and pid not in mine:
        mine.add(pid)
        pid = parents.get(pid)
    return [
        (pid, line)
        for pid, _, line in running
        if pid not in mine and "worktree-remove.py" not in line.lower() and names_path(line, path)
    ]


def probe_in_use(path):
    """Rename the folder and back. Windows refuses while a shell or open file is inside it, and then
    `git worktree remove` would delete only part of it."""
    probe = f"{path}.in-use-check-{os.getpid()}"
    try:
        os.rename(long_path(path), long_path(probe))
    except OSError as error:
        raise Refused(f"it is in use (close any shell, editor or dev server in it): {error.strerror or error}")
    try:
        os.rename(long_path(probe), long_path(path))
    except OSError as error:
        raise Stopped(f"the folder is now called {probe}; rename it back to {path}: {error.strerror or error}")


def check(target, repo, scan_roots, list_processes):
    """Every check that must pass before anything is touched. Returns (path, main, entry count, links)."""
    given = os.path.abspath(target)
    if is_link(given):
        raise Refused("the folder is itself a link")
    path = norm(given)
    trees = worktrees(repo)
    main = trees[0][0]
    registered = dict(trees)

    if path == main:
        raise Refused("that is the main checkout")
    if NEVER in path.split(os.sep):
        raise Refused(f"{NEVER} is never removed")
    if path not in registered:
        raise Refused("not a registered worktree of " + main)
    if registered[path]:
        raise Refused("the worktree is locked")
    if not os.path.isdir(path):
        raise Refused("the folder is missing")
    inside = [other for other in registered if other != path and under(other, path)]
    if inside or under(main, path):
        raise Refused("another checkout is inside it: " + (inside or [main])[0])
    if under(norm(os.getcwd()), path):
        raise Refused("you are inside it; run this from another folder")

    git_ok(repo, "fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main")

    status = git_ok(path, "status", "--porcelain", "--untracked-files=all")
    if status.strip():
        raise Refused("it has uncommitted or untracked files:\n" + status.rstrip())
    hidden = [l for l in git_ok(path, "ls-files", "-v").splitlines() if l[:1].islower() or l[:1] == "S"]
    if hidden:
        raise Refused("files are hidden from git status (assume-unchanged or skip-worktree): " + hidden[0][2:])
    if any(l.startswith("120000 ") for l in git_ok(path, "ls-files", "-s").splitlines()):
        raise Refused("the repo tracks a symlink, which this script does not handle")
    git_dir = git_ok(path, "rev-parse", "--absolute-git-dir").strip()
    for marker in ("rebase-merge", "rebase-apply", "MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "BISECT_LOG"):
        if os.path.exists(os.path.join(git_dir, marker)):
            raise Refused(f"a git operation is unfinished ({marker})")
    head = git_ok(path, "rev-parse", "HEAD").strip()
    if git(repo, "merge-base", "--is-ancestor", head, "refs/remotes/origin/main")[0]:
        raise Refused(f"HEAD {head[:8]} is not in origin/main")

    ignored = git_ok(
        path, "ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory", "--no-empty-directory"
    )
    extra = [e for e in ignored.split("\0") if e and e.rstrip("/").split("/")[-1] != "node_modules"]
    if extra:
        raise Refused("ignored files other than node_modules would be lost: " + ", ".join(extra[:6]))

    try:
        count = node_modules_state(main)
    except ValueError as error:
        raise Refused(f"the main checkout's node_modules is not sound before starting: {error}")

    users = users_of(path, list_processes())
    if users:
        pid, line = users[0]
        raise Refused(f"a running process names it (pid {pid}): {line[:200]}")

    real = norm(os.path.realpath(path))
    for root in scan_roots:
        if not os.path.isdir(root):
            continue
        found, problems = scan(root)
        if problems:
            raise Refused(f"could not check all of {root} for links into it: " + problems[0])
        for link in found:
            if under(norm(link), path):
                continue
            try:
                ends = (link_target(link), norm(os.path.realpath(link)))
            except OSError as error:
                raise Refused(f"could not read the link {link}: {error}")
            if any(under(end, path) or under(end, real) for end in ends):
                raise Refused(f"another folder links into it: {link}")

    links, problems = scan(path)
    if problems:
        raise Refused("could not read all of it: " + problems[0])
    probe_in_use(given)
    return path, main, count, links


def unlink(link):
    """Remove a link itself, never what it points to."""
    target = link_target(link)
    existed = os.path.exists(target)
    if is_junction(link) or (os.name == "nt" and os.path.isdir(link)):
        os.rmdir(link)  # removes a junction or directory symlink only
    else:
        os.unlink(link)
    if os.path.lexists(link):
        raise Stopped(f"could not unlink {link}")
    if existed and not os.path.exists(target):
        raise Stopped(f"the target of {link} disappeared: {target}")


def remove(target, repo, scan_roots, dry_run=False, list_processes=processes, out=print):
    path, main, count, links = check(target, repo, scan_roots, list_processes)
    out(f"checks passed: {path}")
    out(f"links inside: {len(links)}")
    for link in links:
        out(f"  {link} -> {link_target(link)}")
    if dry_run:
        out("dry run: nothing changed")
        return

    def node_modules_unchanged():
        try:
            now = node_modules_state(main)
        except ValueError as error:
            raise Stopped(f"the main checkout's node_modules is damaged: {error}")
        if now != count:
            raise Stopped(f"the main checkout's node_modules went from {count} to {now} entries")

    try:
        for link in links:
            unlink(link)
            out(f"unlinked {link}")
        left, problems = scan(path)
        if left or problems:
            raise Stopped("links or unreadable folders remain: " + (left or problems)[0])
        node_modules_unchanged()
    except OSError as error:
        raise Stopped(f"unlinking failed: {error}")

    code, _, err = git(main, "worktree", "remove", path)
    node_modules_unchanged()
    if code:
        raise Stopped(
            f"git worktree remove refused: {err}\nThe links listed above are already unlinked; do not force it."
        )
    if os.path.lexists(path) or path in dict(worktrees(main)):
        raise Stopped(f"git said it removed it, but it is still there: {path}")
    out(f"removed {path}")
    out(f"node_modules sound: {count} entries, as before. The branch is kept.")


def default_scan_roots(main):
    roots = [os.path.dirname(main)]
    if os.name == "nt":
        roots.append("C:\\tmp")
    if os.environ.get("LOCALAPPDATA"):
        roots.append(os.path.join(os.environ["LOCALAPPDATA"], "Temp", "claude"))
    return roots


def main(argv):
    args = [a for a in argv if a != "--dry-run"]
    dry_run = len(args) != len(argv)
    if len(args) != 1 or args[0].startswith("-"):
        print("usage: python scripts/worktree-remove.py <worktree path> [--dry-run]", file=sys.stderr)
        return 1
    try:
        here = os.path.dirname(os.path.abspath(__file__))
        repo = worktrees(here)[0][0]
        remove(args[0], repo, default_scan_roots(repo), dry_run)
    except Refused as why:
        print(f"REFUSED (nothing changed): {why}")
        return 1
    except Stopped as why:
        print(f"STOPPED part way: {why}")
        return 2
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    sys.exit(main(sys.argv[1:]))
