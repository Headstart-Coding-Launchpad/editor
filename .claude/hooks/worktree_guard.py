"""PreToolUse hook (Bash|PowerShell): stop commands that can delete through a worktree's node_modules junction.

Blocks `git worktree remove` and a recursive delete or move of a wt-* or .claude/worktrees folder (or a
node_modules inside one). Commands that only mention them (grep, echo, commit messages) pass.
It reads the command text, so it guards against slips, not against someone working round it.
"""

import json
import re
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


def protected(parts):
    """The path is a worktree folder (or all of them), or reaches a node_modules inside one."""
    if not parts:
        return False
    if parts[-1] == "launchpad" or parts[-2:] == ["launchpad", "*"]:
        return True
    for i, part in enumerate(parts):
        if part == ".claude" and parts[i + 1 : i + 2] == ["worktrees"]:
            rest = parts[i + 3 :]
            if len(parts) <= i + 2:
                return True
        elif part.startswith("wt-") or (part.startswith("wt") and any(g in part for g in "*?[")):
            rest = parts[i + 1 :]
        else:
            continue
        return all(p in ("*", ".*", "**") for p in rest) or "node_modules" in rest
    return False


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

    def risky(path):
        used = re.findall(r"\$\{?(\w+)", path)
        if any(v.lower() in variables for v in used) or (piped and re.search(r"\$(_|PSItem)\b|^\{\}$", path, re.I)):
            return True
        return protected(components(path, cwd))

    for words, new_statement in segments(command, powershell):
        if new_statement:
            piped, pending = False, None
        words = list(words)

        # assignments and loop variables
        head = words[0]
        match = re.match(r"^\$?(\w+)=(.*)$", head)
        if head.startswith("$") and words[1:2] == ["="]:
            if any(risky(w) for w in words[2:]):
                variables.add(head[1:].lower())
        elif match:
            if match.group(2) and any(risky(w) for w in [match.group(2)] + words[1:]):
                variables.add(match.group(1).lower())
        if words[0] == "for" and words[2:3] == ["in"]:
            if any(risky(w) for w in words[3:]):
                variables.add(words[1].lower())
        elif words[0].startswith("$") and words[1:2] == ["in"]:
            if any(risky(w) for w in words[2:]):
                variables.add(words[0][1:].lower())

        if words[0].startswith("$") and words[1:] in (["in"], ["="]):
            pending = words[0][1:].lower()
            continue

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
            if deletes and (any(risky(r) for r in roots) or any(protected(components(p, [])) for p in named)):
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

        if any(protected(components(a, cwd)) for a in args if not a.startswith("-")):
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
    except Exception as error:  # a bug here must not open the way for the commands it guards
        if not re.search(r"worktree\s+remove|wt-|\.claude[\\/]worktrees", command):
            return None
        what = f"the guard could not read this command ({type(error).__name__})"
    return MESSAGE.format(what=what) if what else None


def main():
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return
    reason = decide(event)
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


if __name__ == "__main__":
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    main()
