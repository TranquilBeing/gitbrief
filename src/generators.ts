import type {
  ChangelogOptions,
  ParsedCommit,
  PrBriefOptions,
  RepoStats,
  StandupOptions,
} from "./types.js";

const SECTION_ORDER: Array<{ key: string; title: string; types: string[] }> = [
  { key: "feat", title: "Features", types: ["feat"] },
  { key: "fix", title: "Bug Fixes", types: ["fix"] },
  { key: "perf", title: "Performance Improvements", types: ["perf"] },
  { key: "refactor", title: "Refactoring", types: ["refactor"] },
  { key: "docs", title: "Documentation", types: ["docs"] },
  { key: "test", title: "Tests", types: ["test"] },
  { key: "maintenance", title: "Maintenance & CI", types: ["chore", "build", "ci", "style"] },
  { key: "other", title: "Other Changes", types: ["other", "revert"] },
];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatCommitBullet(
  commit: ParsedCommit,
  includeHash: boolean,
  repoUrl?: string
): string {
  const scopePrefix = commit.scope ? `**${commit.scope}:** ` : "";
  const hashPart = includeHash
    ? repoUrl
      ? ` ([${commit.shortHash}](${repoUrl.replace(/\/$/, "")}/commit/${commit.hash}))`
      : ` (\`${commit.shortHash}\`)`
    : "";
  return `- ${scopePrefix}${commit.description}${hashPart}`;
}

/**
 * Generate Keep-a-Changelog style Markdown release notes grouped by Conventional Commit type.
 */
export function generateChangelog(
  commits: ParsedCommit[],
  options: ChangelogOptions = {}
): string {
  const version = options.version ?? "Unreleased";
  const date = options.date ?? new Date().toISOString().slice(0, 10);
  const includeHash = options.includeHash ?? true;
  const includeChores = options.includeChores ?? false;

  const lines: string[] = [`## [${version}] - ${date}`, ""];

  if (commits.length === 0) {
    lines.push("_No commits found for this range._");
    return `${lines.join("\n")}\n`;
  }

  const breaking = commits.filter((c) => c.breaking);
  if (breaking.length > 0) {
    lines.push("### Breaking Changes", "");
    for (const c of breaking) {
      const scope = c.scope ? `**${c.scope}:** ` : "";
      const note = c.breakingNote ?? c.description;
      lines.push(`- ${scope}${note} (\`${c.shortHash}\`)`);
    }
    lines.push("");
  }

  const knownTypes = new Set(SECTION_ORDER.flatMap((s) => s.types));

  for (const section of SECTION_ORDER) {
    if (section.key === "maintenance" && !includeChores) continue;

    const matching = commits.filter((c) =>
      section.key === "other"
        ? section.types.includes(c.type) || !knownTypes.has(c.type)
        : section.types.includes(c.type)
    );
    if (matching.length === 0) continue;

    lines.push(`### ${section.title}`, "");
    for (const commit of matching) {
      lines.push(formatCommitBullet(commit, includeHash, options.repoUrl));
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * Generate a daily standup update grouped by date or author.
 */
export function generateStandup(
  commits: ParsedCommit[],
  options: StandupOptions = {}
): string {
  const format = options.format ?? "markdown";
  const groupBy = options.groupBy ?? "date";

  if (commits.length === 0) {
    return "No recent commits found for standup summary.\n";
  }

  const groups = new Map<string, ParsedCommit[]>();
  for (const commit of commits) {
    const key =
      groupBy === "author"
        ? commit.authorName
        : commit.date
          ? commit.date.slice(0, 10)
          : "Undated";
    const bucket = groups.get(key) ?? [];
    bucket.push(commit);
    groups.set(key, bucket);
  }

  const out: string[] = [];
  if (format === "markdown") {
    out.push("## Standup Brief", "");
  } else if (format === "slack") {
    out.push("*Standup Brief*", "");
  } else {
    out.push("Standup Brief", "-------------");
  }

  for (const [groupKey, items] of groups.entries()) {
    if (format === "markdown") {
      out.push(`### ${groupKey}`);
    } else if (format === "slack") {
      out.push(`*${groupKey}*`);
    } else {
      out.push(`\n${groupKey}:`);
    }

    for (const c of items) {
      const tag = c.conventional ? `[${c.type}${c.scope ? `/${c.scope}` : ""}] ` : "";
      if (format === "slack") {
        out.push(`• ${tag}${c.description} (\`${c.shortHash}\`)`);
      } else if (format === "markdown") {
        out.push(`- ${tag}${c.description} (\`${c.shortHash}\`)`);
      } else {
        out.push(`  - ${tag}${c.description} (${c.shortHash})`);
      }
    }
    out.push("");
  }

  return `${out.join("\n").trimEnd()}\n`;
}

/**
 * Generate a structured Pull Request description brief from a branch's commits.
 */
export function generatePrBrief(
  commits: ParsedCommit[],
  options: PrBriefOptions = {}
): string {
  const title = options.title ?? inferPrTitle(commits);
  const breaking = commits.filter((c) => c.breaking);
  const issueRefs = Array.from(new Set(commits.flatMap((c) => c.issueRefs))).sort();
  const scopes = Array.from(
    new Set(commits.map((c) => c.scope).filter((s): s is string => s !== null))
  );

  const lines: string[] = [`# ${title}`, "", "## Summary", ""];

  if (commits.length === 0) {
    lines.push("No commits included in this branch range.");
    return `${lines.join("\n")}\n`;
  }

  const featCount = commits.filter((c) => c.type === "feat").length;
  const fixCount = commits.filter((c) => c.type === "fix").length;
  const scopeSummary = scopes.length > 0 ? ` across ${scopes.map((s) => `\`${s}\``).join(", ")}` : "";
  lines.push(
    `Includes **${commits.length} commit(s)**${scopeSummary} (${featCount} feature(s), ${fixCount} fix(es)).`
  );

  if (options.diffStat) {
    lines.push("", `Diff stats: \`${options.diffStat}\``);
  }

  lines.push("", "## Changes", "");
  for (const c of commits) {
    const label = c.conventional ? `**${c.type}${c.scope ? `(${c.scope})` : ""}:** ` : "";
    lines.push(`- ${label}${c.description} (\`${c.shortHash}\`)`);
  }

  if (breaking.length > 0) {
    lines.push("", "## Breaking Changes", "");
    for (const c of breaking) {
      lines.push(`- ${c.breakingNote ?? c.description}`);
    }
  }

  if (issueRefs.length > 0) {
    lines.push("", "## Linked Issues", "");
    lines.push(issueRefs.map((ref) => `- Related to ${ref}`).join("\n"));
  }

  lines.push(
    "",
    "## Verification Checklist",
    "",
    "- [ ] Automated test suite passes",
    "- [ ] Type check and build succeed",
    "- [ ] Documentation / changelog updated if needed"
  );

  return `${lines.join("\n")}\n`;
}

function inferPrTitle(commits: ParsedCommit[]): string {
  if (commits.length === 1 && commits[0]) {
    return commits[0].subject;
  }
  const primaryFeat = commits.find((c) => c.type === "feat");
  if (primaryFeat) {
    return primaryFeat.subject;
  }
  return commits[0]?.subject ?? "Pull Request Brief";
}

/**
 * Compute aggregate commit metrics, type distribution, top scopes, contributors, and cadence.
 */
export function computeStats(commits: ParsedCommit[]): RepoStats {
  const byType: Record<string, number> = {};
  const scopeCounts = new Map<string, number>();
  const authorCounts = new Map<string, number>();
  const activeDaySet = new Set<string>();
  const weekdayCounts = new Map<string, number>();

  let conventionalCommits = 0;
  let breakingChanges = 0;

  for (const c of commits) {
    if (c.conventional) conventionalCommits += 1;
    if (c.breaking) breakingChanges += 1;

    byType[c.type] = (byType[c.type] ?? 0) + 1;

    if (c.scope) {
      scopeCounts.set(c.scope, (scopeCounts.get(c.scope) ?? 0) + 1);
    }

    if (c.authorName) {
      authorCounts.set(c.authorName, (authorCounts.get(c.authorName) ?? 0) + 1);
    }

    if (c.date) {
      activeDaySet.add(c.date.slice(0, 10));
      const parsedDate = new Date(c.date);
      if (!Number.isNaN(parsedDate.getTime())) {
        const dayName = WEEKDAYS[parsedDate.getUTCDay()];
        if (dayName) {
          weekdayCounts.set(dayName, (weekdayCounts.get(dayName) ?? 0) + 1);
        }
      }
    }
  }

  const topScopes = Array.from(scopeCounts.entries())
    .map(([scope, count]) => ({ scope, count }))
    .sort((a, b) => b.count - a.count || a.scope.localeCompare(b.scope))
    .slice(0, 10);

  const topAuthors = Array.from(authorCounts.entries())
    .map(([author, count]) => ({ author, commits: count }))
    .sort((a, b) => b.commits - a.commits || a.author.localeCompare(b.author))
    .slice(0, 10);

  let busiestWeekday: string | null = null;
  let maxWeekdayCount = 0;
  for (const [day, count] of weekdayCounts.entries()) {
    if (count > maxWeekdayCount) {
      maxWeekdayCount = count;
      busiestWeekday = day;
    }
  }

  const totalCommits = commits.length;
  const conventionalPercent =
    totalCommits === 0 ? 0 : Math.round((conventionalCommits / totalCommits) * 100);

  return {
    totalCommits,
    conventionalCommits,
    conventionalPercent,
    breakingChanges,
    byType,
    topScopes,
    topAuthors,
    activeDays: activeDaySet.size,
    busiestWeekday,
  };
}

export function formatStatsText(stats: RepoStats): string {
  const lines = [
    "Repository Activity Brief",
    "=========================",
    `Total commits:        ${stats.totalCommits}`,
    `Conventional commits: ${stats.conventionalCommits}/${stats.totalCommits} (${stats.conventionalPercent}%)`,
    `Breaking changes:     ${stats.breakingChanges}`,
    `Active days:          ${stats.activeDays}`,
    `Busiest weekday:      ${stats.busiestWeekday ?? "N/A"}`,
  ];

  const types = Object.entries(stats.byType).sort((a, b) => b[1] - a[1]);
  if (types.length > 0) {
    lines.push("", "Commits by type:");
    for (const [type, count] of types) {
      lines.push(`  ${type.padEnd(12)} ${count}`);
    }
  }

  if (stats.topScopes.length > 0) {
    lines.push("", "Top scopes:");
    for (const s of stats.topScopes.slice(0, 5)) {
      lines.push(`  ${s.scope.padEnd(12)} ${s.count}`);
    }
  }

  if (stats.topAuthors.length > 0) {
    lines.push("", "Top contributors:");
    for (const a of stats.topAuthors.slice(0, 5)) {
      lines.push(`  ${a.author.padEnd(20)} ${a.commits}`);
    }
  }

  return `${lines.join("\n")}\n`;
}
