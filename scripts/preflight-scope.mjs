import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SEGMENT = String.raw`[\p{L}\p{N}._ -]+`;
const DOC_PATHS = [
  /^README\.md$/u,
  new RegExp(`^docs/(?:${SEGMENT}/)*${SEGMENT}\\.md$`, "u"),
];
const PLAIN_MODES = new Set(["100644", "000000"]);
const SELF_EXCLUDES = [":!scripts/preflight-scope.mjs", ":!scripts/preflight-scope.test.mjs"];

export function isDocPath(file) {
  if (file.split("/").some((part) => part === "." || part === ".." || part === "")) return false;
  return DOC_PATHS.some((pattern) => pattern.test(file));
}

export function parseRaw(output) {
  const parts = output.split("\0");
  const entries = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const meta = parts[i].match(/^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/);
    if (!meta) throw new Error(`linha de diff inesperada: ${parts[i]}`);
    entries.push({ oldMode: meta[1], newMode: meta[2], status: meta[3], path: parts[i + 1] });
  }
  return entries;
}

export function classify(entries, { referenced = () => false } = {}) {
  if (!Array.isArray(entries) || entries.length === 0) return { docsOnly: false, reason: "nenhum arquivo calculado" };
  for (const entry of entries) {
    if (!["A", "M", "D"].includes(entry.status)) return { docsOnly: false, reason: `status ${entry.status} em ${entry.path}` };
    if (!PLAIN_MODES.has(entry.oldMode) || !PLAIN_MODES.has(entry.newMode)) return { docsOnly: false, reason: `modo de arquivo atipico em ${entry.path}` };
    if (!isDocPath(entry.path)) return { docsOnly: false, reason: `fora da lista de documentacao: ${entry.path}` };
    if (referenced(entry.path)) return { docsOnly: false, reason: `referenciado por codigo, teste ou configuracao: ${entry.path}` };
  }
  return { docsOnly: true, reason: `${entries.length} arquivo(s), todos documentacao isolada` };
}

const git = (args, cwd) => execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

export function diffEntries({ base, head, cwd }) {
  const mergeBase = git(["merge-base", base, head], cwd).trim();
  if (!/^[0-9a-f]{40,64}$/.test(mergeBase)) throw new Error("merge-base invalido");
  return parseRaw(git(["diff", "--raw", "-z", "--no-renames", "--no-abbrev", mergeBase, head], cwd));
}

export function collectEntries({ baseSha, baseRef, head, cwd }) {
  const seen = new Map();
  const add = (entries) => entries.forEach((entry) => seen.set(`${entry.status}:${entry.path}`, entry));
  add(diffEntries({ base: baseSha, head, cwd }));
  if (baseRef) {
    let extra = null;
    try {
      git(["rev-parse", "--verify", "--quiet", `refs/remotes/origin/${baseRef}^{commit}`], cwd);
      extra = `refs/remotes/origin/${baseRef}`;
    } catch {
      extra = null;
    }
    if (extra) add(diffEntries({ base: extra, head, cwd }));
  }
  return [...seen.values()];
}

export function makeReferencedCheck(cwd) {
  return (file) => {
    const parts = file.split("/");
    const patterns = new Set([parts[parts.length - 1], '"docs"', "'docs'"]);
    for (let i = 2; i < parts.length; i++) patterns.add(parts.slice(0, i).join("/"));
    try {
      const out = execFileSync(
        "git",
        ["grep", "-l", "-I", "-F", ...[...patterns].flatMap((p) => ["-e", p]), "--", ".", ":!*.md", ":!docs", ":!package-lock.json", ":!bun.lock", ":!bun.lockb", ":!vercel.json", ":!graphify-out", ":!scripts/comment-baseline.json", ...SELF_EXCLUDES],
        { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      );
      return out.trim().length > 0;
    } catch (error) {
      if (error.status === 1) return false;
      throw error;
    }
  };
}

export function decide(env = process.env, cwd = process.cwd()) {
  try {
    if (env.GITHUB_EVENT_NAME !== "pull_request") return { docsOnly: false, reason: "evento nao e pull_request" };
    if (!env.PR_BASE_SHA || !env.PR_HEAD_SHA) return { docsOnly: false, reason: "SHAs do PR ausentes" };
    const entries = collectEntries({ baseSha: env.PR_BASE_SHA, baseRef: env.PR_BASE_REF, head: env.PR_HEAD_SHA, cwd });
    return classify(entries, { referenced: makeReferencedCheck(cwd) });
  } catch (error) {
    return { docsOnly: false, reason: `falha ao calcular a lista de arquivos (${String(error.message).split("\n")[0]})` };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = decide();
  const line = `Escopo do preflight: ${result.docsOnly ? "VIA CURTA (documentacao isolada)" : "FLUXO COMPLETO"} - ${result.reason}`;
  console.log(line);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `docs_only=${result.docsOnly}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Escopo do preflight\n\n${line}\n`);
}
