"""PreToolUse hook (Bash|PowerShell): stop commands that can delete through a worktree's node_modules junction.

Blocks `git worktree remove`, `git clean -x/-X` in a worktree, and a recursive delete or move of a worktree
folder (wt-*, .claude/worktrees, launchpad-main or anything in `git worktree list`) or a node_modules inside one.
Commands that only mention them (grep, echo, commit messages) pass.
It reads the command text, so it guards against slips, not against someone working round it.
Any error inside the guard allows the command, with a note on stderr.
"""

import fnmatch
import functools
import json
import os
import re
import subprocess
import sys

MESSAGE = (
    "Blocked: {what}. Worktrees hold junctions into HSC Repl\\node_modules and this can delete through them. "
    'Use: python "C:/Users/rflem/Documents/LaunchPad/HSC Repl/scripts/worktree-remove.py" <worktree path> '
    "[--dry-run] (only with Ryan's OK or after a merged branch is live). If it refuses, leave the folder and report."
)

SHELLS = {"bash", "sh", "zsh", "cmd", "powershell", "pwsh"}
WRAPPERS = {"sudo", "env", "command", "builtin", "nohup", "time", "exec", "xargs", "timeout", "nice", "call", "&", "."}
KEYWORDS = {"do", "then", "else", "elif", "if", "while", "until", "!", "{", "}"}
CHANGE_DIR = {"cd", "pushd", "set-location", "sl", "chdir", "push-location"}
# PowerShell parameters whose value is not a path being deleted or moved
VALUE_PARAMS = ("-destination", "-filter", "-include", "-exclude", "-erroraction", "-ea", "-newname", "-credential")

# $x = cmd, $x=cmd, [void]$script:x += cmd (PowerShell)
ASSIGNMENT = re.compile(r"^(?:\[[\w.\[\]]+\])?\$\{?([\w:]+)\}?(?:[.\[][\w.\[\]]*)?(?:[-+*/]?=(.*))?$", re.S)

HEREDOC = re.compile(r"(?<!<)<<(?!<)-?[ \t]*(['\"]?)([A-Za-z_]\w*)\1")


def strip_heredocs(command):
    """(command without heredoc bodies, bodies that are fed to a shell)."""
    lines, kept, fed, i = command.split("\n"), [], [], 0
    while i < len(lines):
        line = lines[i]
        kept.append(line)
        i += 1
        for match in HEREDOC.finditer(line):
            end = next((j for j in range(i, len(lines)) if lines[j].strip() == match.group(2)), None)
            if end is None:
                continue
            words = re.split(r"[;&|(]", line[: match.start()])[-1].split()
            if words and base(words[0]) in SHELLS:
                fed.append("\n".join(lines[i:end]))
            i = end + 1
    return "\n".join(kept), fed


def base(word):
    name = re.split(r"[\\/]", word.strip("\"'"))[-1].lower()
    return name[:-4] if name.endswith(".exe") else name


def closing(text, start):
    """Index of the ) that closes the ( just before start, skipping quoted text."""
    depth, quote, i = 1, "", start
    while i < len(text):
        c = text[i]
        if quote:
            quote = "" if c == quote else quote
        elif c in "\"'":
            quote = c
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if not depth:
                return i
        i += 1
    return len(text)


def segments(text, powershell):
    """[(words, starts a new statement)] for every simple command, including those in substitutions."""
    out, nested = [], []
    words, word, has_word = [], [], False
    fresh, braces, i, n = True, 0, 0, len(text)

    def end_word():
        nonlocal has_word
        if has_word:
            words.append("".join(word))
        word.clear()
        has_word = False

    def end_segment(new_statement=False):
        nonlocal words, fresh
        end_word()
        if words:
            out.append((words, fresh))
            words, fresh = [], False
        fresh = fresh or new_statement

    escape = "`" if powershell else "\\"
    while i < n:
        c = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if powershell and c == "@" and nxt in "\"'":  # here-string
            end = text.find("\n" + nxt + "@", i + 2)
            end = n if end == -1 else end
            word.append(text[i + 2 : end])
            has_word = True
            i = end + 3
            continue
        if c == "'":
            end = text.find("'", i + 1)
            end = n if end == -1 else end
            word.append(text[i + 1 : end])
            has_word = True
            i = end + 1
        elif c == '"':
            i += 1
            has_word = True
            while i < n and text[i] != '"':
                if text[i] == escape and i + 1 < n and text[i + 1] in '"$`\\':
                    word.append(text[i + 1])
                    i += 2
                elif text.startswith("$(", i):
                    end = closing(text, i + 2)
                    nested.append(text[i + 2 : end])
                    word.append(text[i : end + 1])
                    i = end + 1
                elif not powershell and text[i] == "`":
                    end = text.find("`", i + 1)
                    end = n if end == -1 else end
                    nested.append(text[i + 1 : end])
                    i = end + 1
                else:
                    word.append(text[i])
                    i += 1
            i += 1
        elif c == escape and nxt == "\n":
            i += 2
        elif c == escape and nxt and (powershell or nxt in " \t\"'$`\\;&|()#"):
            # any other backslash is kept, so Windows paths stay readable
            word.append(nxt)
            has_word = True
            i += 2
        elif c == "#" and not has_word:
            end = text.find("\n", i)
            i = n if end == -1 else end
        elif c in " \t\r":
            end_word()
            i += 1
        elif c in "\n;":
            end_segment(True)
            i += 1
        elif c in "&|":
            if c == "&" and (nxt == ">" or (word and word[-1] in "<>")):
                word.append(c)  # a redirect such as 2>&1
                i += 1
            elif powershell and c == "&" and not words and not has_word and nxt != "&":
                i += 1  # call operator
            else:
                double = nxt == c
                end_segment(double or c == "&")
                i += 2 if double else 1
        elif c in "()" or (c == "`" and not powershell):
            if c == "(" and word and word[-1] == "$":
                word.pop()
                has_word = bool(word)
            end_segment()
            i += 1
        elif c == "{" and not has_word and nxt != "}":
            braces += 1
            end_segment()
            i += 1
        elif c == "}" and braces and "${" not in "".join(word):
            braces -= 1
            end_segment()
            i += 1
        else:
            word.append(c)
            has_word = True
            i += 1
    end_segment()
    for inner in nested:
        out += segments(inner, powershell)
    return out


def components(path, cwd):
    """Lower-case path parts, resolved against the folder the command runs in."""
    path = path.strip("\"'").replace("\\", "/").lower()
    path = re.sub(r"^/([a-z])(?=/|$)", r"\1:", path)  # Git Bash: /c/tmp
    absolute = path.startswith(("/", "~", "$")) or re.match(r"[a-z]:", path)
    parts = [] if absolute else list(cwd)
    for part in path.split("/"):
        if part in ("", "."):
            continue
        if part == ".." and parts and parts[-1] != "..":
            parts.pop()
        else:
            parts.append(part)
    return parts


@functools.lru_cache(maxsize=None)
def registered():
    """The folders `git worktree list` knows, the main checkout first."""
    result = subprocess.run(
        ["git", "-C", os.path.dirname(os.path.abspath(__file__)), "worktree", "list", "--porcelain"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=5,
        check=True,
    )
    return tuple(line[9:] for line in result.stdout.splitlines() if line.startswith("worktree "))


def trees():
    """registered() as path parts. Empty when git cannot say: the name rules still apply."""
    try:
        return [components(path, []) for path in registered()]
    except Exception as error:
        note(f"could not list worktrees, using folder names only ({error!r})")
        return []


def note(text):
    print(f"worktree_guard: {text}", file=sys.stderr)


def only_stars(rest):
    return all(p in ("*", ".*", "**") for p in rest)


def worktree_name(parts):
    """The path is a worktree folder by its name (or all of them), or reaches a node_modules inside one."""
    if not parts:
        return False
    if parts[-1] == "launchpad" or parts[-2:] == ["launchpad", "*"]:
        return True
    for i, part in enumerate(parts):
        wildcard = part.startswith("wt") and any(g in part for g in "*?[")
        if part == ".claude" and parts[i + 1 : i + 2] == ["worktrees"]:
            rest = parts[i + 3 :]
            if len(parts) <= i + 2:
                return True
        elif part.startswith("wt-") or part == "launchpad-main" or wildcard:
            rest = parts[i + 1 :]
        else:
            continue
        return only_stars(rest) or "node_modules" in rest
    return False


def matches(parts, tree):
    """parts name the start of tree, wildcards included."""
    return len(parts) <= len(tree) and all(fnmatch.fnmatchcase(t, p) for p, t in zip(parts, tree))


def protected(parts, how="delete"):
    """Deleting or moving this path would reach a worktree.

    how: "delete" is the path being removed; "mention" is a path piped on to a delete, where the main checkout
    does not count; "hold" is a path put in a variable, where folders above a worktree do not count either.
    """
    if not parts:
        return False
    if worktree_name(parts):
        return True
    known = trees()
    if how != "delete" and known and parts == known[0]:
        return False
    for number, tree in enumerate(known):
        main = number == 0
        if main and how != "delete":
            continue
        if matches(parts, tree):  # the worktree itself, or a folder above it
            if how != "hold" or len(parts) == len(tree):
                return True
        elif matches(parts[: len(tree)], tree):  # inside it
            rest = parts[len(tree) :]
            if only_stars(rest) or (not main and "node_modules" in rest):
                return True
    return False


def in_worktree(parts):
    """The folder is in a worktree other than the main checkout."""
    if any(p.startswith("wt-") or p == "launchpad-main" for p in parts):
        return True
    if any(parts[i : i + 2] == [".claude", "worktrees"] and len(parts) > i + 2 for i in range(len(parts))):
        return True
    return any(parts[: len(tree)] == tree for tree in trees()[1:])


def narrow_find(args):
    """A find whose deletes are limited by one plain -name filter that cannot match node_modules."""
    if any(a in ("-L", "-follow", "-o", "-or", "!", "-not", ",") for a in args):
        return False
    acts = [i for i, a in enumerate(args) if a in ("-delete", "-exec", "-execdir")]
    names = [i for i, a in enumerate(args[:-1]) if a in ("-name", "-iname")]
    if len(names) != 1 or not acts or names[0] > acts[0]:
        return False
    pattern = args[names[0] + 1].lower()
    literal = re.sub(r"\[[^\]]*\]|[*?]", "", pattern)
    return len(literal) > 1 and not fnmatch.fnmatchcase("node_modules", pattern) and not worktree_name([pattern])


def git_clean(args, cwd, variables):
    """`git clean -x` or -X run in a worktree: it removes ignored files, node_modules junctions included."""
    i, folder, unknown = 0, cwd, False
    while i < len(args) and args[i].startswith("-"):
        if args[i] == "-C" and i + 1 < len(args):
            unknown = unknown or any(v.lower() in variables for v in re.findall(r"\$\{?(\w+)", args[i + 1]))
            folder = components(args[i + 1], folder)
        i += 2 if args[i] in ("-C", "-c", "--git-dir", "--work-tree", "--namespace") else 1
    if args[i : i + 1] != ["clean"]:
        return False
    flags = [a for a in args[i + 1 :] if a.startswith("-")]
    short = "".join(a[1:].split("e")[0] for a in flags if not a.startswith("--"))
    if "n" in short or "--dry-run" in flags:
        return False
    return ("x" in short or "X" in short) and (unknown or in_worktree(folder))


def arguments(words, powershell_style):
    """The path arguments of a delete or move command."""
    paths, skip, literal = [], False, False
    for word in words:
        low = word.lower()
        if skip:
            skip = False
        elif literal:
            paths.append(word)
        elif word == "--":
            literal = True
        elif powershell_style and low.startswith("-"):
            skip = low in VALUE_PARAMS
        elif low.startswith("-") or re.fullmatch(r"//?[a-z](:[a-z-]*)?", low) or re.match(r"\d?>", low):
            continue
        else:
            paths += [p for p in word.split(",") if p]
    return paths


def recursive_delete(name, args, powershell):
    lows = [a.lower() for a in args]
    ps_recurse = any(len(a.split(":")[0]) > 1 and "-recurse".startswith(a.split(":")[0]) for a in lows)
    cmd_recurse = any(a in ("/s", "//s") or re.fullmatch(r"(//?[a-z])+", a) and "/s" in a for a in lows)
    if name in ("remove-item", "ri"):
        return ps_recurse
    if name == "rm":
        short = any(re.fullmatch(r"-[a-z]*r[a-z]*", a) for a in lows)
        return (ps_recurse or "--recursive" in lows) if powershell else (short or "--recursive" in lows)
    if name in ("rd", "rmdir", "del", "erase"):
        return cmd_recurse or (powershell and ps_recurse)
    return False


def inspect(command, powershell, cwd, depth=0):
    """What is wrong with the command, or None."""
    if depth > 4:
        return None
    command = command.replace("\r\n", "\n")
    command, fed = strip_heredocs(command)
    for body in fed:
        found = inspect(body, False, cwd, depth + 1)
        if found:
            return found

    cwd = list(cwd)
    variables = set()  # names holding a protected path
    piped = False  # an earlier command in this statement named a protected path
    pending = None  # `foreach ($d in (...))` or `$d = (...)`: the value is in the brackets that follow

    def risky(path, how="delete"):
        used = re.findall(r"\$\{?(\w+)", path)
        if any(v.lower() in variables for v in used) or (piped and re.search(r"\$(_|PSItem)\b|^\{\}$", path, re.I)):
            return True
        return protected(components(path, cwd), how)

    for words, new_statement in segments(command, powershell):
        if new_statement:
            piped, pending = False, None
        words = list(words)

        # assignments and loop variables
        head = words[0]
        match = re.match(r"^\$?(\w+)=(.*)$", head)
        if head.startswith("$") and words[1:2] == ["="]:
            if any(risky(w, "hold") for w in words[2:]):
                variables.add(head[1:].lower())
        elif match:
            if match.group(2) and any(risky(w, "hold") for w in [match.group(2)] + words[1:]):
                variables.add(match.group(1).lower())
        if words[0] == "for" and words[2:3] == ["in"]:
            if any(risky(w, "hold") for w in words[3:]):
                variables.add(words[1].lower())
        elif words[0].startswith("$") and words[1:2] == ["in"]:
            if any(risky(w, "hold") for w in words[2:]):
                variables.add(words[0][1:].lower())

        if words[0].startswith("$") and words[1:] in (["in"], ["="]):
            pending = words[0][1:].lower()
            continue

        # PowerShell: `$r = cmd` runs cmd, so look at what follows the assignment
        assigned = []
        while powershell and words:
            target = ASSIGNMENT.match(words[0])
            if not target:
                break
            if target.group(2) is not None:  # $x=cmd
                value, rest = target.group(2), words[1:]
            elif len(words) > 1 and re.match(r"^[-+*/]?=", words[1]):  # $x = cmd, $x =cmd
                value, rest = words[1].split("=", 1)[1], words[2:]
            else:
                break
            words = ([value] if value else []) + rest
            if any(risky(w, "hold") for w in words):
                variables.add(target.group(1).lower())
            assigned = words[:1]

        fed_by_pipe = False
        while words:
            first = words[0].lower()
            if first in KEYWORDS or re.match(r"^\w+=", first):
                words.pop(0)
            elif base(first) in WRAPPERS:
                fed_by_pipe = fed_by_pipe or base(first) == "xargs"
                words.pop(0)
                while words and (words[0].startswith("-") or re.fullmatch(r"\d+[smhd]?", words[0])):
                    words.pop(0)
            else:
                break
        if not words:
            continue
        name, args = base(words[0]), words[1:]

        if name == "git":
            i = 0
            while i < len(args) and args[i].startswith("-"):
                i += 2 if args[i] in ("-C", "-c", "--git-dir", "--work-tree", "--namespace") else 1
            rest = args[i:]
            if rest[:1] == ["worktree"] and [a for a in rest[1:] if not a.startswith("-")][:1] == ["remove"]:
                return "direct `git worktree remove`"
            if git_clean(args, cwd, variables):
                return "`git clean -x` in a worktree (leave out -x and -X, or delete the named files)"
        elif name in SHELLS:
            for i, arg in enumerate(args):
                low = arg.lower()
                is_cmd = name == "cmd" and low in ("/c", "//c", "/k", "//k")
                is_posix = name in ("bash", "sh", "zsh") and re.fullmatch(r"-[a-z]*c", low)
                is_ps = name in ("powershell", "pwsh") and low in ("-c", "-command", "-commandwithargs")
                if is_cmd or is_posix or is_ps:
                    inner = args[i + 1] if is_posix and i + 1 < len(args) else " ".join(args[i + 1 :])
                    found = inspect(inner, is_ps or (is_cmd and powershell), cwd, depth + 1)
                    if found:
                        return found
                    break
        elif name in ("eval", "invoke-expression", "iex"):
            found = inspect(" ".join(args), powershell, cwd, depth + 1)
            if found:
                return found
        elif name in CHANGE_DIR:
            paths = arguments(args, powershell)
            if paths:
                cwd = components(paths[0], cwd)
        elif name == "find":
            roots = []
            for arg in args:
                if arg.startswith("-"):
                    break
                roots.append(arg)
            deletes = "-delete" in args or any(
                a in ("-exec", "-execdir") and base(args[i + 1]) in ("rm", "mv") for i, a in enumerate(args[:-1])
            )
            named = [args[i + 1] for i, a in enumerate(args[:-1]) if a in ("-name", "-iname", "-path")]
            if deletes and any(protected(components(p, [])) for p in named):
                return "a delete or move of worktree folders through `find`"
            if deletes and not narrow_find(args) and any(risky(r) for r in roots or ["."]):
                return "a delete or move of worktree folders through `find`"
        elif recursive_delete(name, args, powershell):
            paths = arguments(args, name in ("remove-item", "ri") or powershell)
            if any(risky(p) for p in paths) or (piped and (fed_by_pipe or not paths)):
                return "a recursive delete of a worktree folder"
        elif name in ("mv", "move-item", "mi", "move", "rename-item", "rni", "ren"):
            lows = [a.lower() for a in args]
            ps = name not in ("mv", "move", "ren") or powershell
            paths = arguments(args, ps)
            named = [args[i + 1] for i, a in enumerate(lows[:-1]) if a in ("-path", "-literalpath")]
            if named:
                sources = named
            elif "-t" in lows or "-destination" in lows or name in ("rename-item", "rni", "ren"):
                sources = [p for p in paths if "-t" not in lows or p != args[lows.index("-t") + 1]]
                if name in ("rename-item", "rni", "ren"):
                    sources = sources[:1]
            else:
                sources = paths[:-1] if len(paths) > 1 else paths
            if any(risky(p) for p in sources) or (piped and (fed_by_pipe or not sources)):
                return "a move of a worktree folder"

        if any(protected(components(a, cwd), "mention") for a in args + assigned if not a.startswith("-")):
            piped = True
            if pending:
                variables.add(pending)
    return None


def decide(event):
    """The reason to block this tool call, or None."""
    tool = event.get("tool_name")
    command = (event.get("tool_input") or {}).get("command")
    if tool not in ("Bash", "PowerShell") or not isinstance(command, str):
        return None
    try:
        what = inspect(command, tool == "PowerShell", components(event.get("cwd") or "", []))
    except Exception as error:  # a bug here must never block every command
        note(f"could not check this command, allowing it ({error!r})")
        return None
    return MESSAGE.format(what=what) if what else None


def main():
    try:
        reason = decide(json.load(sys.stdin))
        if reason:
            print(
                json.dumps(
                    {
                        "hookSpecificOutput": {
                            "hookEventName": "PreToolUse",
                            "permissionDecision": "deny",
                            "permissionDecisionReason": reason,
                        }
                    }
                )
            )
    except Exception as error:
        note(f"failed, allowing the command ({error!r})")


if __name__ == "__main__":
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    main()
