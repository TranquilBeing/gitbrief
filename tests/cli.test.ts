import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../src/cli.js";

const tempDirs: string[] = [];

function createFixtureFile(content: string): { dir: string; file: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gitbrief-cli-"));
  tempDirs.push(dir);
  const file = path.join(dir, "commits.log");
  fs.writeFileSync(file, content, "utf8");
  return { dir, file };
}

function captureCli(argv: string[], cwd: string) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const code = runCli(argv, {
    cwd,
    stdout: (text) => stdout.push(text),
    stderr: (text) => stderr.push(text),
  });
  return { code, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("gitbrief CLI", () => {
  const sampleLog = [
    "aaaa1111|2026-10-12T09:00:00Z|Yohan K|yohan@example.com|feat(api): add batch endpoint (#10)",
    "bbbb2222|2026-10-12T10:30:00Z|Yohan K|yohan@example.com|fix(api): handle empty payload (#11)",
  ].join("\n");

  it("produces changelog, standup, pr brief, and stats from --input file", () => {
    const { dir } = createFixtureFile(sampleLog);

    const cl = captureCli(
      ["changelog", "--input", "commits.log", "--version", "v1.2.0", "--date", "2026-10-12"],
      dir
    );
    expect(cl.code).toBe(0);
    expect(cl.stdout).toContain("## [v1.2.0] - 2026-10-12");
    expect(cl.stdout).toContain("add batch endpoint");

    const standup = captureCli(["standup", "--input", "commits.log", "--format", "slack"], dir);
    expect(standup.code).toBe(0);
    expect(standup.stdout).toContain("*Standup Brief*");

    const pr = captureCli(["pr", "--input", "commits.log"], dir);
    expect(pr.code).toBe(0);
    expect(pr.stdout).toContain("Related to #10");

    const stats = captureCli(["stats", "--input", "commits.log", "--json"], dir);
    expect(stats.code).toBe(0);
    const parsed = JSON.parse(stats.stdout) as { totalCommits: number; conventionalPercent: number };
    expect(parsed.totalCommits).toBe(2);
    expect(parsed.conventionalPercent).toBe(100);
  });

  it("returns exit code 2 for unknown commands or missing input files", () => {
    const { dir } = createFixtureFile(sampleLog);
    expect(captureCli(["bogus"], dir).code).toBe(2);
    expect(captureCli(["stats", "--input", "missing.log"], dir).code).toBe(2);
  });
});
