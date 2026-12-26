import { describe, expect, it } from "vitest";
import {
  computeStats,
  formatStatsText,
  generateChangelog,
  generatePrBrief,
  generateStandup,
} from "../src/generators.js";
import { parseGitLogText } from "../src/parser.js";

const SAMPLE_PIPE_LOG = [
  "a1b2c3d4e5|2026-10-12T10:00:00Z|Yohan K|yohan@example.com|feat(cli)!: drop deprecated v0 flags (#18)",
  "b2c3d4e5f6|2026-10-12T11:30:00Z|Yohan K|yohan@example.com|fix(parser): handle CRLF line endings (#21)",
  "c3d4e5f6a7|2026-10-11T16:45:00Z|Maya Lin|maya@example.com|perf(core): cache formatted output",
  "d4e5f6a7b8|2026-10-11T09:20:00Z|Maya Lin|maya@example.com|chore(ci): add node 20 matrix",
  "e5f6a7b8c9|2026-10-10T14:00:00Z|Yohan K|yohan@example.com|Initial scratch notes",
].join("\n");

describe("gitbrief generators", () => {
  const commits = parseGitLogText(SAMPLE_PIPE_LOG);

  it("generates Keep-a-Changelog markdown with breaking changes and optional chores", () => {
    const md = generateChangelog(commits, {
      version: "v1.0.0",
      date: "2026-10-12",
      repoUrl: "https://github.com/TranquilBeing/gitbrief",
    });

    expect(md).toContain("## [v1.0.0] - 2026-10-12");
    expect(md).toContain("### Breaking Changes");
    expect(md).toContain("### Features");
    expect(md).toContain("### Bug Fixes");
    expect(md).toContain("### Performance Improvements");
    expect(md).not.toContain("### Maintenance & CI");
    expect(md).toContain("https://github.com/TranquilBeing/gitbrief/commit/a1b2c3d4e5");

    const withChores = generateChangelog(commits, { includeChores: true });
    expect(withChores).toContain("### Maintenance & CI");
  });

  it("generates standup updates in markdown, slack, and plain formats", () => {
    const md = generateStandup(commits, { format: "markdown", groupBy: "date" });
    expect(md).toContain("## Standup Brief");
    expect(md).toContain("### 2026-10-12");

    const slack = generateStandup(commits, { format: "slack", groupBy: "author" });
    expect(slack).toContain("*Yohan K*");
    expect(slack).toContain("• [feat/cli]");

    const plain = generateStandup(commits, { format: "plain" });
    expect(plain).toContain("Standup Brief");
  });

  it("generates a PR brief with linked issues, breaking changes, and diff stats", () => {
    const pr = generatePrBrief(commits, {
      title: "Release v1.0 CLI overhaul",
      diffStat: "6 files changed, 240 insertions(+), 32 deletions(-)",
    });

    expect(pr).toContain("# Release v1.0 CLI overhaul");
    expect(pr).toContain("5 commit(s)");
    expect(pr).toContain("6 files changed, 240 insertions(+), 32 deletions(-)");
    expect(pr).toContain("## Breaking Changes");
    expect(pr).toContain("Related to #18");
    expect(pr).toContain("Related to #21");
  });

  it("computes repository analytics accurately", () => {
    const stats = computeStats(commits);
    expect(stats.totalCommits).toBe(5);
    expect(stats.conventionalCommits).toBe(4);
    expect(stats.conventionalPercent).toBe(80);
    expect(stats.breakingChanges).toBe(1);
    expect(stats.activeDays).toBe(3);
    expect(stats.topAuthors[0]).toEqual({ author: "Yohan K", commits: 3 });

    const rendered = formatStatsText(stats);
    expect(rendered).toContain("Conventional commits: 4/5 (80%)");
  });
});
