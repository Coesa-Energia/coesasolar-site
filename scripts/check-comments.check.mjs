import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findComments, check, increases } from './check-comments.mjs';

test('counts JS, TS, and JSX comments without counting markers in strings', () => {
  assert.deepEqual(findComments('example.ts', 'const url = "https://example.com";\nconst value = 1; // remove'), [2]);
  assert.deepEqual(findComments('example.tsx', 'const view = <div>{/* remove */}</div>;'), [1]);
});

test('counts every line of a multiline comment', () => {
  assert.deepEqual(findComments('example.ts', '/* old\nnew */'), [1, 2]);
});

test('preserves required TypeScript reference directives', () => {
  assert.deepEqual(findComments('vite-env.d.ts', '/// <reference types="vite/client" />\nconst value = 1; // remove'), [2]);
  assert.deepEqual(findComments('example.ts', '/// <reference this is prose.'), [1]);
  assert.deepEqual(findComments('example.ts', 'const n = 1;\n/// <reference types="vite/client" />'), [2]);
});

test('rejects a new comment and requires tightening after a removal', () => {
  assert.deepEqual(check({ 'a.ts': 1 }, { 'a.ts': 0 }), ['a.ts: 1 comment lines; allowed 0']);
  assert.deepEqual(check({ 'a.ts': 0 }, { 'a.ts': 1 }), ['a.ts: baseline is stale (0 comment lines; allowed 1)']);
  assert.deepEqual(check({}, { 'a.ts': 1 }), ['a.ts: baseline is stale (0 comment lines; allowed 1)']);
});

test('baseline update rejects an increase even when another file decreases', () => {
  assert.deepEqual(increases({ 'a.ts': 2, 'b.ts': 0 }, { 'a.ts': 1, 'b.ts': 1 }), [
    'a.ts: 2 comment lines; allowed 1',
  ]);
});

function sandbox(baseline, source) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratchet-'));
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.copyFileSync(path.join(root, 'scripts/check-comments.mjs'), path.join(dir, 'scripts/check-comments.mjs'));
  fs.writeFileSync(path.join(dir, 'scripts/comment-baseline.json'), baseline);
  fs.writeFileSync(path.join(dir, 'a.ts'), source);
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  spawnSync('git', ['init', '-q'], { cwd: dir });
  spawnSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

function runRatchet(dir, env = {}) {
  return spawnSync(process.execPath, [path.join(dir, 'scripts/check-comments.mjs')], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, COMMENT_RATCHET_STRICT: '', ...env },
  });
}

test('comment count above baseline is a visible warning, not a failure', () => {
  const dir = sandbox('{}', 'const a = 1 // c\n');
  try {
    const result = runRatchet(dir);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /^::warning title=/m);
    assert.match(result.stderr, /a\.ts: 1 comment lines; allowed 0/);
    assert.equal(runRatchet(dir, { COMMENT_RATCHET_STRICT: '1' }).status, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('equal count passes without warning; unreadable baseline or unparsable source still fails', () => {
  const ok = sandbox('{"a.ts": 1}', 'const a = 1 // c\n');
  const badBaseline = sandbox('{broken', 'const a = 1\n');
  const badSource = sandbox('{}', 'const = = (\n');
  try {
    const result = runRatchet(ok);
    assert.equal(result.status, 0);
    assert.doesNotMatch(result.stdout, /::warning/);
    assert.notEqual(runRatchet(badBaseline).status, 0);
    assert.notEqual(runRatchet(badSource).status, 0);
  } finally {
    for (const dir of [ok, badBaseline, badSource]) fs.rmSync(dir, { recursive: true, force: true });
  }
});
