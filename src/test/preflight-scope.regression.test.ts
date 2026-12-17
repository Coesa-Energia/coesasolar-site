import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("preflight-scope: via curta so para documentacao isolada", () => {
  it("passa a suite node:test de scripts/preflight-scope.test.mjs", () => {
    const result = spawnSync(process.execPath, ["--test", join(process.cwd(), "scripts/preflight-scope.test.mjs")], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: { ...process.env, GITHUB_EVENT_NAME: "", PR_BASE_SHA: "", PR_HEAD_SHA: "", PR_BASE_REF: "" },
    });
    expect(`${result.stdout}${result.stderr}`).toMatch(/fail 0/);
    expect(result.status).toBe(0);
  }, 120_000);
});
