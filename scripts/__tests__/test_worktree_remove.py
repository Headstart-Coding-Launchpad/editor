"""python scripts/__tests__/test_worktree_remove.py

Everything happens in a throwaway folder: its own git repo, its own origin and its own node_modules.
"""

import importlib.util
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True  # a __pycache__ would make the worktree dirty

SCRIPT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "worktree-remove.py")
spec = importlib.util.spec_from_file_location("worktree_remove", SCRIPT)
tool = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tool)


def run(cwd, *args):
    subprocess.run(args, cwd=cwd, check=True, capture_output=True)


def write(path, text="x"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(text)


def junction(link, target):
    if os.name == "nt":
        run(os.path.dirname(link), "cmd", "/c", "mklink", "/J", link, target)
    else:
        os.symlink(target, link, target_is_directory=True)


class WorktreeRemoveTest(unittest.TestCase):
    def setUp(self):
        self.tmp = os.path.realpath(tempfile.mkdtemp(prefix="wtremove-"))
        self.addCleanup(self.clean_up)
        self.area = os.path.join(self.tmp, "LaunchPad")
        self.repo = os.path.join(self.area, "Repl")
        origin = os.path.join(self.tmp, "origin.git")
        os.makedirs(self.repo)
        run(self.tmp, "git", "init", "-q", "--bare", "-b", "main", origin)
        run(self.repo, "git", "init", "-q", "-b", "main")
        for key, value in (("user.name", "Test"), ("user.email", "test@example.invalid"), ("core.autocrlf", "false")):
            run(self.repo, "git", "config", key, value)
        write(os.path.join(self.repo, ".gitignore"), "node_modules/\n*.log\n")
        write(os.path.join(self.repo, "a.txt"))
        write(os.path.join(self.repo, "functions", "index.js"))
        run(self.repo, "git", "add", "-A")
        run(self.repo, "git", "commit", "-q", "-m", "one")
        run(self.repo, "git", "remote", "add", "origin", origin)
        run(self.repo, "git", "push", "-q", "origin", "main")

        self.modules = os.path.join(self.repo, "node_modules")
        write(os.path.join(self.modules, ".bin", "vite"))
        write(os.path.join(self.modules, ".package-lock.json"))
        write(os.path.join(self.modules, "vite", "package.json"))

        self.tree = os.path.join(self.area, "wt-one")
        run(self.repo, "git", "worktree", "add", "-q", "-b", "feature/one", self.tree)
        self.link = os.path.join(self.tree, "node_modules")
        junction(self.link, self.modules)
        self.log = []

    def clean_up(self):
        # unlink first, so the clean-up cannot follow a junction either
        for link in tool.scan(self.tmp)[0]:
            tool.unlink(link)

        def writable(function, path, _):
            os.chmod(path, 0o700)
            function(path)

        shutil.rmtree(self.tmp, onerror=writable)

    def remove(self, target=None, **kwargs):
        kwargs.setdefault("list_processes", lambda: [])
        tool.remove(target or self.tree, self.repo, [self.area], out=self.log.append, **kwargs)

    def assert_modules_intact(self):
        for name in (".bin/vite", ".package-lock.json", "vite/package.json"):
            self.assertTrue(os.path.isfile(os.path.join(self.modules, name)), name)

    def refused(self, words, target=None, **kwargs):
        with self.assertRaises(tool.Refused) as raised:
            self.remove(target, **kwargs)
        self.assertIn(words, str(raised.exception))
        self.assertTrue(tool.is_link(self.link), "a refusal must change nothing")
        self.assert_modules_intact()

    def test_removes_the_worktree_and_the_junction_targets_survive(self):
        other = os.path.join(self.tmp, "outside")
        write(os.path.join(other, "keep.txt"))
        junction(os.path.join(self.tree, "functions", "node_modules"), other)  # a second one, further down
        self.assertTrue(tool.is_link(self.link))
        self.remove(list_processes=tool.processes)
        self.assertFalse(os.path.exists(self.tree))
        self.assert_modules_intact()
        self.assertTrue(os.path.isfile(os.path.join(other, "keep.txt")))
        branches = subprocess.run(["git", "branch"], cwd=self.repo, capture_output=True, text=True).stdout
        self.assertIn("feature/one", branches)

    def test_dry_run_changes_nothing(self):
        self.remove(dry_run=True)
        self.assertTrue(tool.is_link(self.link))
        self.assertTrue(os.path.isdir(self.tree))
        self.assertIn("dry run: nothing changed", self.log)

    def test_refuses_what_is_not_a_removable_worktree(self):
        self.refused("main checkout", self.repo)
        self.refused("not a registered", os.path.join(self.area, "nothing"))
        keep = os.path.join(self.area, "launchpad-main")
        run(self.repo, "git", "worktree", "add", "-q", "--detach", keep)
        self.refused("never removed", keep)
        run(self.repo, "git", "worktree", "lock", self.tree)
        self.refused("locked")

    def test_refuses_dirty(self):
        write(os.path.join(self.tree, "new.txt"))
        self.refused("uncommitted or untracked")

    def test_refuses_a_hidden_change(self):
        run(self.tree, "git", "update-index", "--assume-unchanged", "a.txt")
        write(os.path.join(self.tree, "a.txt"), "changed")
        self.refused("hidden from git status")

    def test_refuses_commits_that_are_not_on_origin_main(self):
        write(os.path.join(self.tree, "b.txt"))
        run(self.tree, "git", "add", "-A")
        run(self.tree, "git", "commit", "-q", "-m", "two")
        self.refused("not in origin/main")
        run(self.tree, "git", "push", "-q", "origin", "HEAD:main")
        self.remove()
        self.assertFalse(os.path.exists(self.tree))

    def test_refuses_ignored_files(self):
        write(os.path.join(self.tree, "secret.log"))
        self.refused("secret.log")

    def test_refuses_when_another_folder_links_into_it(self):
        junction(os.path.join(self.area, "borrower"), self.tree)
        self.refused("links into it")

    def test_refuses_a_link_to_something_inside_it(self):
        inner = os.path.join(self.tree, "node_modules")
        junction(os.path.join(self.area, "borrower"), os.path.join(inner, "vite"))
        self.refused("links into it")

    def test_refuses_when_a_process_names_it(self):
        sleeper = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)", self.tree + os.sep + "x"])
        try:
            self.refused("running process", list_processes=tool.processes)
        finally:
            sleeper.kill()
            sleeper.wait()

    @unittest.skipUnless(os.name == "nt", "only Windows locks a folder a process sits in")
    def test_refuses_when_a_shell_sits_inside_it(self):
        for folder in (self.tree, os.path.join(self.tree, "functions")):
            sleeper = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"], cwd=folder)
            try:
                self.refused("in use")
                self.refused("in use", dry_run=True)
                self.assertTrue(os.path.isfile(os.path.join(self.tree, "a.txt")))
            finally:
                sleeper.kill()
                sleeper.wait()
        self.assertEqual([n for n in os.listdir(self.area) if n.startswith("wt-one")], ["wt-one"])

    def test_refuses_when_main_node_modules_is_already_unsound(self):
        os.remove(os.path.join(self.modules, ".package-lock.json"))
        with self.assertRaises(tool.Refused):
            self.remove()
        self.assertTrue(tool.is_link(self.link))

    def test_a_similar_name_is_not_a_process_match(self):
        path = os.path.join("C:\\", "a", "wt-one")
        self.assertTrue(tool.names_path('node "C:/a/wt-one/x.js"', path))
        self.assertTrue(tool.names_path("cd /c/a/wt-one && npm run dev", path))
        self.assertFalse(tool.names_path("node C:/a/wt-one-two/x.js", path))

    def test_command_line_refuses_from_its_own_repo(self):
        scripts = os.path.join(self.repo, "scripts")
        os.makedirs(scripts)
        shutil.copy(SCRIPT, scripts)
        result = subprocess.run(
            [sys.executable, "-B", os.path.join(scripts, "worktree-remove.py"), self.repo, "--dry-run"],
            cwd=self.tmp,
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn("main checkout", result.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
