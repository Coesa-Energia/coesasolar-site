import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test, { after } from "node:test";
import { classify, decide, isDocPath } from "./preflight-scope.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const dirs = [];
after(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

const git = (cwd, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.t", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "scope-"));
  dirs.push(dir);
  git(dir, "init", "-q", "-b", "main");
  mkdirSync(join(dir, "docs/sub"), { recursive: true });
  mkdirSync(join(dir, "src"), { recursive: true });
  writeFileSync(join(dir, "README.md"), "a\n");
  writeFileSync(join(dir, "docs/guia.md"), "a\n");
  writeFileSync(join(dir, "docs/sub/usado.md"), "a\n");
  writeFileSync(join(dir, "src/app.ts"), "export const a = 1;\nreadFile('docs/sub/usado.md');\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  return dir;
}

function branch(dir, change) {
  const base = git(dir, "rev-parse", "HEAD");
  git(dir, "checkout", "-q", "-b", `pr-${Math.random().toString(36).slice(2)}`);
  change(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "pr");
  return base;
}

function run(dir, base, extra = {}) {
  const head = git(dir, "rev-parse", "HEAD");
  return decide({ GITHUB_EVENT_NAME: "pull_request", PR_BASE_SHA: base, PR_HEAD_SHA: head, PR_BASE_REF: "main", ...extra }, dir);
}

test("PR so de documentacao escolhe a via curta", () => {
  const dir = repo();
  const base = branch(dir, () => {
    writeFileSync(join(dir, "README.md"), "b\n");
    writeFileSync(join(dir, "docs/guia.md"), "b\n");
    writeFileSync(join(dir, "docs/novo.md"), "n\n");
  });
  assert.equal(run(dir, base).docsOnly, true);
});

test("mudanca mista ou de codigo escolhe o fluxo completo", () => {
  const dir = repo();
  const base = branch(dir, () => {
    writeFileSync(join(dir, "docs/guia.md"), "b\n");
    writeFileSync(join(dir, "src/app.ts"), "export const a = 2;\n");
  });
  const result = run(dir, base);
  assert.equal(result.docsOnly, false);
  assert.match(result.reason, /src\/app\.ts/);
});

for (const [file, text] of [
  ["package.json", "{}"],
  ["package-lock.json", "{}"],
  [".github/workflows/ci.yml", "x: 1"],
  [".githooks/pre-push", "x"],
  ["supabase/migrations/1.sql", "select 1"],
  ["bun.lock", "x"],
  ["scripts/x.sh", "echo"],
  ["public/a.md", "x"],
  ["public/llms.txt", "x"],
  [".lovable/plan.md", "x"],
  ["src/app/page.tsx", "x"],
  ["next.config.js", "x"],
  [".agents/skills/a/SKILL.md", "x"],
  ["docs/dados.json", "{}"],
  ["docs/a.MD", "x"],
  ["docs/a.md.ts", "x"],
  ["content/post.md", "x"],
]) {
  test(`arquivo fora da lista (${file}) forca o fluxo completo`, () => {
    const dir = repo();
    const base = branch(dir, () => {
      mkdirSync(join(dir, file, ".."), { recursive: true });
      writeFileSync(join(dir, file), text);
    });
    assert.equal(run(dir, base).docsOnly, false);
  });
}

test("documento referenciado por codigo forca o fluxo completo", () => {
  const dir = repo();
  const base = branch(dir, () => writeFileSync(join(dir, "docs/sub/usado.md"), "b\n"));
  const result = run(dir, base);
  assert.equal(result.docsOnly, false);
  assert.match(result.reason, /referenciado/);
});

test("vercel.json que so cita README.md no ignoreCommand nao conta como referencia, mas e arquivo de configuracao", () => {
  const dir = repo();
  writeFileSync(join(dir, "vercel.json"), '{"ignoreCommand":"git diff --quiet HEAD^ HEAD -- . \':!README.md\' \':!docs/**\'"}\n');
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "vercel");
  const base = branch(dir, () => writeFileSync(join(dir, "README.md"), "b\n"));
  assert.equal(run(dir, base).docsOnly, true);
  const dir2 = repo();
  const base2 = branch(dir2, () => writeFileSync(join(dir2, "vercel.json"), "{}\n"));
  assert.equal(run(dir2, base2).docsOnly, false);
});

test("o proprio script de escopo e seu teste nao contam como referencia", () => {
  const dir = repo();
  mkdirSync(join(dir, "scripts"));
  writeFileSync(join(dir, "scripts/preflight-scope.mjs"), "const x = '\"docs\"';\n");
  writeFileSync(join(dir, "scripts/preflight-scope.test.mjs"), "const x = 'guia.md';\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "scripts");
  const base = branch(dir, () => writeFileSync(join(dir, "docs/guia.md"), "b\n"));
  assert.equal(run(dir, base).docsOnly, true);
});

test("delete de documento isolado usa a via curta; delete de documento usado, nao", () => {
  const dir = repo();
  const base = branch(dir, () => rmSync(join(dir, "docs/guia.md")));
  assert.equal(run(dir, base).docsOnly, true);
  const dir2 = repo();
  const base2 = branch(dir2, () => rmSync(join(dir2, "docs/sub/usado.md")));
  assert.equal(run(dir2, base2).docsOnly, false);
});

test("rename de doc para doc usa a via curta; rename de doc para codigo, nao", () => {
  const dir = repo();
  const base = branch(dir, () => git(dir, "mv", "docs/guia.md", "docs/guia-novo.md"));
  assert.equal(run(dir, base).docsOnly, true);
  const dir2 = repo();
  const base2 = branch(dir2, () => git(dir2, "mv", "docs/guia.md", "src/guia.ts"));
  assert.equal(run(dir2, base2).docsOnly, false);
});

test("symlink .md e arquivo executavel sao ambiguos e vao ao fluxo completo", () => {
  const dir = repo();
  const base = branch(dir, () => symlinkSync("../src/app.ts", join(dir, "docs/link.md")));
  assert.equal(run(dir, base).docsOnly, false);
  const dir2 = repo();
  const base2 = branch(dir2, () => writeFileSync(join(dir2, "docs/exec.md"), "x\n", { mode: 0o755 }));
  assert.equal(run(dir2, base2).docsOnly, false);
});

test("calcula contra o merge-base: main com codigo nao contamina nem esconde o PR", () => {
  const dir = repo();
  git(dir, "checkout", "-q", "-b", "pr");
  writeFileSync(join(dir, "docs/guia.md"), "b\n");
  git(dir, "commit", "-qam", "doc");
  git(dir, "checkout", "-q", "main");
  writeFileSync(join(dir, "src/app.ts"), "export const a = 3;\nreadFile('docs/sub/usado.md');\n");
  git(dir, "commit", "-qam", "codigo na main");
  const mainTip = git(dir, "rev-parse", "HEAD");
  git(dir, "checkout", "-q", "pr");
  assert.equal(run(dir, mainTip).docsOnly, true);
  writeFileSync(join(dir, "src/app.ts"), "export const a = 9;\n");
  git(dir, "commit", "-qam", "codigo no pr");
  assert.equal(run(dir, mainTip).docsOnly, false);
});

test("codigo em commit anterior do PR nao e escondido pelo ultimo commit", () => {
  const dir = repo();
  const base = branch(dir, () => writeFileSync(join(dir, "src/app.ts"), "export const a = 5;\n"));
  writeFileSync(join(dir, "docs/guia.md"), "b\n");
  git(dir, "commit", "-qam", "doc depois");
  assert.equal(run(dir, base).docsOnly, false);
});

test("falha ao calcular, SHA invalido, evento fora de PR ou diff vazio caem no fluxo completo", () => {
  const dir = repo();
  const base = branch(dir, () => writeFileSync(join(dir, "docs/guia.md"), "b\n"));
  assert.equal(run(dir, "0".repeat(40)).docsOnly, false);
  assert.equal(run(dir, base, { GITHUB_EVENT_NAME: "push" }).docsOnly, false);
  assert.equal(run(dir, base, { PR_BASE_SHA: "" }).docsOnly, false);
  assert.equal(classify([]).docsOnly, false);
  assert.equal(decide({ GITHUB_EVENT_NAME: "pull_request", PR_BASE_SHA: base, PR_HEAD_SHA: base }, tmpdir()).docsOnly, false);
  assert.equal(isDocPath("docs/../src/app.ts"), false);
});

test("CLI escreve docs_only e escolhe a via curta em PR de documentacao", () => {
  const dir = repo();
  const base = branch(dir, () => writeFileSync(join(dir, "docs/guia.md"), "b\n"));
  const out = join(dir, "..", `out-${Date.now()}`);
  writeFileSync(out, "");
  const result = spawnSync(process.execPath, [join(ROOT, "scripts/preflight-scope.mjs")], {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, GITHUB_EVENT_NAME: "pull_request", PR_BASE_SHA: base, PR_HEAD_SHA: git(dir, "rev-parse", "HEAD"), GITHUB_OUTPUT: out },
  });
  assert.equal(result.status, 0);
  assert.match(readFileSync(out, "utf8"), /docs_only=true/);
  rmSync(out);
});

test("workflow: o job continua se chamando preflight, sem paths, sem continue-on-error, e a bateria so e pulada em docs_only", () => {
  const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
  const job = ci.slice(ci.indexOf("\n  preflight:\n"));
  assert.doesNotMatch(ci, /^\s*paths(-ignore)?:/m);
  assert.doesNotMatch(ci, /continue-on-error/);
  assert.doesNotMatch(job, /^ {4}name:/m);
  assert.doesNotMatch(job, /^ {4}if:/m);
  assert.match(job, /fetch-depth: 0/);
  assert.equal((job.match(/if: steps\.scope\.outputs\.docs_only != 'true'/g) ?? []).length, 3);
  assert.match(job, /- run: npm run preflight:ci\n {8}if: steps\.scope\.outputs\.docs_only != 'true'/);
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.scripts["preflight:ci"], "npm run models:retirement:check && npm run lint && npm run typecheck && npm test");
  assert.equal(pkg.scripts.lint, "eslint .");
  assert.equal(pkg.scripts.prelint, "npm run lint:comments");
  assert.match(readFileSync(join(ROOT, ".githooks/pre-push"), "utf8"), /BLOQUEADO/);
});
