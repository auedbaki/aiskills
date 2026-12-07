"""Verifier self-test: for every task, a known-good solution must PASS and a known-bad one must FAIL.
Run before every eval (CI) so a broken verifier can never publish results."""
import glob, os, re, shutil, subprocess, sys, tempfile

BENCH = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOL = os.path.join(BENCH, "verify", "solutions")
failures = 0

for task_file in sorted(glob.glob(os.path.join(BENCH, "tasks", "*.yaml"))):
    text = open(task_file).read()
    tid = re.search(r"^id:\s*(\S+)", text, re.M).group(1)
    fixture = re.search(r"^fixture:\s*(\S+)", text, re.M)
    verify = re.search(r"^verify:\s*(.+)$", text, re.M).group(1)
    sol = os.path.join(SOL, f"{tid}.py")
    if not os.path.exists(sol):
        print(f"{tid}: MISSING reference solution"); failures += 1; continue
    for mode, want in (("good", 0), ("bad", 1)):
        work = tempfile.mkdtemp()
        if fixture:
            shutil.copytree(os.path.join(BENCH, "fixtures", fixture.group(1)), work, dirs_exist_ok=True)
        subprocess.run([sys.executable, sol, mode], cwd=work, check=True, env={**os.environ, "PYTHONPATH": SOL})
        r = subprocess.run(["bash", "-c", verify], cwd=work, capture_output=True, text=True, env={**os.environ, "BENCH_DIR": BENCH})
        got = 0 if r.returncode == 0 else 1
        msg = (r.stdout + r.stderr).strip().splitlines()[-1:] or [""]
        status = "ok " if got == want else "BAD"
        if got != want: failures += 1
        print(f"{status} {tid:16} {mode:4} -> {'PASS' if got == 0 else 'FAIL'}  {msg[0][:90]}")
        shutil.rmtree(work, ignore_errors=True)

print("verifier self-test", "ok" if not failures else f"FAILED ({failures})")
sys.exit(1 if failures else 0)
