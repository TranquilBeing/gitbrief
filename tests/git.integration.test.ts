import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isGitAvailable, readGitLog } from "../src/git.js";

const tempRepos: string[] = [];

afterEach(() => {
  while (tempRepos.length > 0) {
    const dir = tempRepos.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("git integration", () => {
  it.runIf(isGitAvailable())("reads commits directly from a real git repository", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gitbrief-repo-"));
    tempRepos.push(dir);

    const git = (args: string[]) =>
      execFileSync("git", args, {
        cwd: dir,
        stdio: "ignore",
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: "Yohan K",
          GIT_AUTHOR_EMAIL: "yohan@example.com",
          GIT_COMMITTER_NAME: "Yohan K",
          GIT_COMMITTER_EMAIL: "yohan@example.com",
        },
      });

    git(["init"]);
    fs.writeFileSync(path.join(dir, "index.ts"), "export const a = 1;\n");
    git(["add", "."]);
    git(["commit", "-m", "feat(core): initial module (#1)"]);

    fs.writeFileSync(path.join(dir, "index.ts"), "export const a = 2;\n");
    git(["add", "."]);
    git(["commit", "-m", "fix(core): update exported constant (#2)"]);

    const commits = readGitLog({ cwd: dir });
    expect(commits).toHaveLength(2);
    expect(commits[0]?.type).toBe("fix");
    expect(commits[0]?.issueRefs).toEqual(["#2"]);
    expect(commits[1]?.type).toBe("feat");
  });
});
