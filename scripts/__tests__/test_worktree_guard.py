"""python scripts/__tests__/test_worktree_guard.py (nothing is run: the guard only reads command text)"""

import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import unittest

sys.dont_write_bytecode = True

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOOK = os.path.join(ROOT, ".claude", "hooks", "worktree_guard.py")
spec = importlib.util.spec_from_file_location("worktree_guard", HOOK)
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)

LP = "C:/Users/x/Documents/LaunchPad"
WIN = "C:\\Users\\x\\Documents\\LaunchPad"
REPL = LP + "/HSC Repl"

BLOCKED = {
    "Bash": [
        "git worktree remove ../wt-a",
        f'git -C "{REPL}" worktree remove --force "{LP}/wt-a"',
        "git -c core.x=1 worktree remove wt-a",
        'cd "x" && git worktree remove wt-a 2>&1 | tail -1',
        'echo "$(git worktree remove wt-a)"',
        "bash -c 'git worktree remove wt-a'",
        "bash <<'EOF'\ngit worktree remove wt-a\nEOF",
        f'rm -rf "{LP}/wt-a"',
        "rm -r ../wt-a/",
        "rm -fR ../wt-*",
        "rm --recursive .claude/worktrees",
        "rm -rf .claude/worktrees/agent-1",
        "rm -rf ../wt-a/node_modules",
        "rm -rf ../wt-a/*",
        f'cd "{LP}/wt-a" && rm -rf .',
        f'cd "{LP}/wt-a" && rm -rf node_modules',
        f'cd "{LP}" && rm -rf *',
        "mv ../wt-a /c/tmp/old",
        'for d in ../wt-*; do rm -rf "$d"; done',
        f'W="{LP}/wt-a"; rm -rf "$W"',
        "ls -d ../wt-* | xargs rm -rf",
        "find .. -maxdepth 1 -name 'wt-*' -exec rm -rf {} +",
        f'cmd //c rmdir //s //q "{WIN}\\wt-a"',
        f'cmd /c "rd /s /q {WIN}\\wt-a"',
        "powershell -Command \"Remove-Item -Recurse -Force ../wt-a\"",
    ],
    "PowerShell": [
        "git worktree remove ..\\wt-a",
        f'git -C "{WIN}\\HSC Repl" worktree remove "{WIN}\\wt-a"',
        f'Remove-Item -Recurse -Force "{WIN}\\wt-a"',
        f"Remove-Item '{WIN}\\wt-a' -r -fo",
        "ri -rec ..\\wt-a",
        f"Remove-Item -LiteralPath {WIN}\\wt-a\\node_modules -Recurse",
        "rmdir -Recurse .claude\\worktrees\\agent-1",
        "cmd /c rmdir /s /q ..\\wt-a",
        "cmd /c \"rd /s/q ..\\wt-a\"",
        "Move-Item ..\\wt-a C:\\tmp\\old",
        "Move-Item -Destination C:\\tmp\\old -Path ..\\wt-a",
        "Get-ChildItem ..\\wt-* | Remove-Item -Recurse -Force",
        "gci .. -Filter wt-* ; $d = '..\\wt-a'; Remove-Item $d -Recurse",
        "foreach ($d in (Get-ChildItem ..\\wt-*)) { Remove-Item $d -Recurse -Force }",
        "Get-Item ..\\wt-a | ForEach-Object { Remove-Item $_ -Recurse }",
    ],
}

ALLOWED = {
    "Bash": [
        "git worktree list --porcelain",
        "git worktree add -b feature/x ../wt-x origin/main",
        "grep -rn 'git worktree remove' .claude",
        "echo git worktree remove ../wt-a",
        'echo "never rm -rf ../wt-a"',
        'git commit -m "block git worktree remove and rm -rf wt-a"',
        "git commit -m \"$(cat <<'EOF'\nfix: x\n\ngit worktree remove followed a junction; rm -rf wt-a (it's bad)\nEOF\n)\"",
        "cat > notes.md <<'EOF'\ngit worktree remove wt-a\nrm -rf ../wt-a\nEOF",
        "ls  # git worktree remove wt-a",
        f'python "{REPL}/scripts/worktree-remove.py" "{LP}/wt-a" --dry-run',
        f'cmd //c rmdir "{WIN}\\wt-a\\node_modules"',
        "rmdir ../wt-a/node_modules",
        "rm -rf dist node_modules/.vite",
        f'rm -rf "{LP}/wt-a/dist"',
        f'cd "{LP}/wt-a" && rm -rf coverage',
        "rm ../wt-a/notes.txt",
        "mv notes.txt ../wt-a/notes.txt",
        f'cd "{LP}/wt-a" && mv src/a.js src/b.js',
        "ls ../wt-* | grep a; rm -rf dist",
    ],
    "PowerShell": [
        "git worktree list",
        "Select-String -Pattern 'git worktree remove' -Path x.md",
        "Write-Output 'Remove-Item -Recurse ..\\wt-a'",
        "git commit -m @'\ngit worktree remove; rm -r wt-a\n'@",
        f'cmd /c rmdir "{WIN}\\wt-a\\node_modules"',
        "Remove-Item ..\\wt-a\\notes.txt",
        "Remove-Item -Recurse -Force dist",
        "Get-ChildItem ..\\wt-a -Recurse",
        "Copy-Item -Recurse ..\\wt-a\\dist C:\\tmp\\out",
    ],
}


TMP = "C:/tmp/hsc-quiz"
TREES = [REPL, TMP, LP + "/launchpad-main", LP + "/wt-a", REPL + "/.claude/worktrees/agent-1"]

# (tool, cwd, command)
TREE_BLOCKED = [
    ("PowerShell", REPL, "$r = git worktree remove ..\\wt-a"),
    ("PowerShell", REPL, "$r=git worktree remove ..\\wt-a"),
    ("PowerShell", REPL, "$null = Remove-Item -Recurse -Force ..\\wt-a"),
    ("PowerShell", REPL, "$null=Remove-Item -Recurse ..\\wt-a"),
    ("PowerShell", REPL, "[void]$script:r += git worktree remove ..\\wt-a"),
    ("PowerShell", REPL, "$a = $b = git worktree remove ..\\wt-a"),
    ("PowerShell", REPL, "$d = '..\\wt-a' | Remove-Item -Recurse"),
    ("Bash", REPL, f'rm -rf "{LP}/launchpad-main"'),
    ("Bash", REPL, "rm -rf ../launchpad-main/node_modules"),
    ("Bash", REPL, "mv ../launchpad-main /c/tmp/old"),
    ("PowerShell", REPL, "Remove-Item -Recurse -Force ..\\launchpad-main"),
    ("Bash", REPL, "rm -rf C:/tmp/hsc-quiz"),
    ("Bash", REPL, "rm -rf /c/tmp/hsc-quiz/"),
    ("Bash", REPL, "rm -rf /c/tmp/hsc-*"),
    ("Bash", REPL, "rm -rf /c/tmp"),
    ("Bash", REPL, "cd /c/tmp && rm -rf *"),
    ("Bash", REPL, "rm -rf /c/tmp/hsc-quiz/node_modules"),
    ("Bash", TMP, "rm -rf ."),
    ("Bash", REPL, f'rm -rf "{REPL}"'),
    ("PowerShell", REPL, "Move-Item C:\\tmp\\hsc-quiz C:\\tmp\\old"),
    ("PowerShell", REPL, "Get-Item C:\\tmp\\hsc-quiz | Remove-Item -Recurse"),
    ("Bash", REPL, "for d in /c/tmp/hsc-quiz; do rm -rf $d; done"),
    ("Bash", f"{LP}/wt-a", "git clean -fdx"),
    ("Bash", f"{LP}/wt-a", "git clean -X -f -d"),
    ("Bash", REPL, f'git -C "{LP}/wt-a" clean -ffdx'),
    ("Bash", REPL, "cd /c/tmp/hsc-quiz && git clean -xfd"),
    ("PowerShell", REPL, "git -C C:\\tmp\\hsc-quiz clean -d -f -X"),
    ("Bash", REPL, 'for d in ../wt-*; do git -C "$d" clean -fdx; done'),
    ("Bash", f"{LP}/wt-a", "find . -delete"),
    ("Bash", f"{LP}/wt-a", "find . -name '*' -delete"),
    ("Bash", f"{LP}/wt-a", "find . -name 'node_*' -exec rm -rf {} +"),
    ("Bash", f"{LP}/wt-a", "find . -delete -name '*.orig'"),
    ("Bash", f"{LP}/wt-a", "find . -name '*.orig' -o -type f -delete"),
    ("Bash", f"{LP}/wt-a", "find . ! -name '*.orig' -delete"),
    ("Bash", f"{LP}/wt-a", "find -L . -name '*.orig' -delete"),
]

TREE_ALLOWED = [
    ("PowerShell", REPL, "$r = git worktree list"),
    ("PowerShell", REPL, "$msg = 'git worktree remove is blocked'"),
    ("PowerShell", REPL, "$null = Remove-Item -Recurse -Force dist"),
    ("Bash", REPL, "rm -rf dist"),
    ("Bash", REPL, "rm -rf node_modules/.vite"),
    ("Bash", REPL, f'W="{REPL}"; rm -rf "$W/dist"'),
    ("Bash", REPL, "t=/c/tmp; rm -rf $t/scratch"),
    ("Bash", REPL, "rm -rf /c/tmp/other"),
    ("Bash", REPL, "rm -rf C:/tmp/hsc-quiz/dist"),
    ("Bash", TMP, "rm -rf coverage"),
    ("PowerShell", REPL, "Get-ChildItem . -Filter *.log | Remove-Item -Recurse"),
    ("Bash", REPL, "git clean -fdx"),
    ("Bash", f"{LP}/wt-a", "git clean -fd"),
    ("Bash", f"{LP}/wt-a", "git clean -ndx"),
    ("Bash", f"{LP}/wt-a", "git clean -xd --dry-run"),
    ("Bash", f"{LP}/wt-a", "find . -name '*.orig' -delete"),
    ("Bash", f"{LP}/wt-a", "find . -type f -iname '*.rej' -exec rm {} +"),
    ("Bash", REPL, "find . -name __pycache__ -exec rm -rf {} +"),
    ("Bash", REPL, f"find {LP}/wt-a -name '*.orig' -delete"),
]


def event(tool_name, command, cwd=REPL):
    return {"tool_name": tool_name, "tool_input": {"command": command}, "cwd": cwd}


class GuardTest(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, guard, "registered", guard.registered)
        guard.registered = lambda: TREES

    def test_blocks_by_folder(self):
        for tool_name, cwd, command in TREE_BLOCKED:
            with self.subTest(tool=tool_name, cwd=cwd, command=command):
                self.assertIn("worktree-remove.py", guard.decide(event(tool_name, command, cwd)) or "")

    def test_allows_by_folder(self):
        for tool_name, cwd, command in TREE_ALLOWED:
            with self.subTest(tool=tool_name, cwd=cwd, command=command):
                self.assertIsNone(guard.decide(event(tool_name, command, cwd)))

    def test_an_internal_error_allows(self):
        def broken():
            raise RuntimeError("boom")

        for name in ("registered", "segments"):
            with self.subTest(broken=name):
                original = getattr(guard, name)
                setattr(guard, name, lambda *a, **k: broken())
                errors = io.StringIO()
                try:
                    with contextlib.redirect_stderr(errors):
                        result = guard.decide(event("Bash", "rm -rf /c/tmp/other"))
                finally:
                    setattr(guard, name, original)
                self.assertIsNone(result)
                self.assertIn("boom", errors.getvalue())

    def test_git_failing_keeps_the_name_rules(self):
        def broken():
            raise OSError("no git")

        guard.registered = broken
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertIsNotNone(guard.decide(event("Bash", "git worktree remove x")))
            self.assertIsNotNone(guard.decide(event("Bash", "rm -rf ../wt-a")))

    def test_blocks(self):
        for tool_name, commands in BLOCKED.items():
            for command in commands:
                with self.subTest(tool=tool_name, command=command):
                    self.assertIn("worktree-remove.py", guard.decide(event(tool_name, command)) or "")

    def test_allows(self):
        for tool_name, commands in ALLOWED.items():
            for command in commands:
                with self.subTest(tool=tool_name, command=command):
                    self.assertIsNone(guard.decide(event(tool_name, command)))

    def test_the_session_folder_counts(self):
        inside = f"{LP}/wt-a"
        self.assertIsNotNone(guard.decide(event("Bash", "rm -rf node_modules", inside)))
        self.assertIsNone(guard.decide(event("Bash", "rm -rf dist", inside)))

    def test_other_tools_pass(self):
        self.assertIsNone(guard.decide(event("Read", "git worktree remove x")))

    def test_hook_protocol(self):
        def hook(payload):
            return subprocess.run(
                [sys.executable, "-B", HOOK], input=payload, capture_output=True, text=True, check=True
            ).stdout

        denied = json.loads(hook(json.dumps(event("Bash", "git worktree remove x"))))
        self.assertEqual(denied["hookSpecificOutput"]["permissionDecision"], "deny")
        self.assertEqual(hook(json.dumps(event("Bash", "git status"))), "")
        self.assertEqual(hook("not json"), "")
        self.assertEqual(hook("[1]"), "")


if __name__ == "__main__":
    unittest.main(verbosity=2)
