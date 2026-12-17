import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import parser from '@typescript-eslint/parser';
import ts from 'typescript';

const baselinePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'comment-baseline.json');
const sourcePattern = /\.[cm]?[jt]sx?$/;

export function findComments(file, source) {
  const processed = ts.preProcessFile(source, true, true);
  const directives = [
    ...processed.referencedFiles,
    ...processed.typeReferenceDirectives,
    ...processed.libReferenceDirectives,
  ];
  const comments = parser.parse(source, { filePath: file, comment: true, jsx: true, sourceType: 'module' }).comments
    .filter(comment => !directives.some(directive => comment.range[0] <= directive.pos && directive.pos < comment.range[1]));
  return [...new Set(comments.flatMap(comment => Array.from(
    { length: comment.loc.end.line - comment.loc.start.line + 1 },
    (_, index) => comment.loc.start.line + index,
  )))];
}

function counts() {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
    .toString().split('\0').filter(file => sourcePattern.test(file) && fs.existsSync(file));
  return Object.fromEntries(files.sort().map(file => [file, findComments(file, fs.readFileSync(file, 'utf8')).length]));
}

export function check(current, baseline) {
  return [...new Set([...Object.keys(current), ...Object.keys(baseline)])].flatMap(file => {
    const count = current[file] ?? 0;
    const allowed = baseline[file] ?? 0;
    if (count > allowed) return [`${file}: ${count} comment lines; allowed ${allowed}`];
    if (count < allowed) return [`${file}: baseline is stale (${count} comment lines; allowed ${allowed})`];
    return [];
  });
}

export function increases(current, baseline) {
  return Object.entries(current).flatMap(([file, count]) => count > (baseline[file] ?? 0)
    ? [`${file}: ${count} comment lines; allowed ${baseline[file] ?? 0}`] : []);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const current = counts();
  if (process.argv.includes('--write-baseline')) {
    const exists = fs.existsSync(baselinePath);
    const baseline = exists ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : {};
    const failures = exists ? increases(current, baseline) : [];
    if (failures.length) {
      console.error(`Comment ratchet failed:\n${failures.join('\n')}`);
      process.exitCode = 1;
    } else {
      fs.writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
    }
  } else {
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
    const failures = check(current, baseline);
    if (failures.length) {
      console.error(`Comment ratchet failed:\n${failures.join('\n')}`);
      if (process.env.COMMENT_RATCHET_STRICT === '1') {
        process.exitCode = 1;
      } else {
        const shown = failures.slice(0, 10).join('%0A');
        const more = failures.length > 10 ? `%0A(+${failures.length - 10} arquivos, veja o log)` : '';
        console.log(`::warning title=Contagem de comentarios difere do baseline::${failures.length} arquivo(s). Aviso, nao bloqueia.%0A${shown}${more}`);
        if (process.env.GITHUB_STEP_SUMMARY) {
          fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Aviso: contagem de comentarios difere do baseline\n\n${failures.length} arquivo(s). Nao bloqueia o PR.\n\n\`\`\`\n${failures.join('\n')}\n\`\`\`\n`);
        }
      }
    } else {
      console.log(`Comment ratchet passed: ${Object.values(current).reduce((a, b) => a + b, 0)} remaining comment lines in JS/TS.`);
    }
  }
}
