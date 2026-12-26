#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeStats,
  formatStatsText,
  generateChangelog,
  generatePrBrief,
  generateStandup,
} from "./generators.js";
import { readGitDiffStat, readGitLog } from "./git.js";
import { parseGitLogText } from "./parser.js";
import type { ParsedCommit } from "./types.js";

const VERSION = "1.0.0";

export interface CliIO {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  cwd?: string;
}

const defaultIO: CliIO = {
  stdout: (text) => process.stdout.write(text.endsWith("\n") ? text : `${text}\n`),
  stderr: (text) => process.stderr.write(text.endsWith("\n") ? text : `${text}\n`),
};

function printHelp(io: CliIO): void {
  io.stdout(`gitbrief v${VERSION} — Turn git commit history into standups, changelogs, PR briefs, and stats

Usage:
  gitbrief standup [options]      Generate a daily standup summary
  gitbrief changelog [options]    Generate Keep-a-Changelog Markdown release notes
  gitbrief pr [options]           Generate a Pull Request description brief
  gitbrief stats [options]        Compute repository commit and contributor metrics

Common options:
  --since <expr>      Git date filter (e.g. "24 hours ago", "7 days ago")
  --until <expr>      Git upper date bound
  --author <name>     Filter commits by author
  --range <spec>      Git revision range (e.g. v1.0.0..HEAD, main..HEAD)
  --limit <n>         Limit maximum commits analyzed
  --cwd <dir>         Repository directory (default: current directory)
  --input <file>      Read exported git log text from a file instead of invoking git
  --json              Emit structured JSON output

Standup options:
  --format <fmt>      markdown (default), plain, or slack
  --group-by <field>  date (default) or author

Changelog options:
  --version <ver>     Release label (default: Unreleased)
  --date <YYYY-MM-DD> Release date (default: today)
  --repo-url <url>    Link commit hashes to a GitHub/GitLab repository URL
  --include-chores    Include chore/ci/build/style commits

PR brief options:
  --title <text>      Override inferred PR title

Global options:
  -h, --help          Show this help text
  -v, --version       Print version`);
}

interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

const VALUE_FLAGS = new Set([
  "since",
  "until",
  "author",
  "range",
  "limit",
  "cwd",
  "input",
  "format",
  "group-by",
  "version",
  "date",
  "repo-url",
  "title",
]);

function parseArgv(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? "";
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const name = token.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-") && VALUE_FLAGS.has(name)) {
          flags[name] = next;
          i += 1;
        } else {
          flags[name] = true;
        }
      }
    } else if (token === "-h") {
      flags["help"] = true;
    } else if (token === "-v") {
      flags["cli-version"] = true;
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

function loadCommits(flags: Record<string, string | boolean>, cwd: string): ParsedCommit[] {
  if (typeof flags["input"] === "string") {
    const filePath = path.isAbsolute(flags["input"])
      ? flags["input"]
      : path.resolve(cwd, flags["input"]);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Input file not found: ${filePath}`);
    }
    const content = fs.readFileSync(filePath, "utf8");
    const commits = parseGitLogText(content);
    const limit = typeof flags["limit"] === "string" ? Number(flags["limit"]) : undefined;
    const authorNeedle =
      typeof flags["author"] === "string" ? flags["author"].toLowerCase() : undefined;
    const filtered = authorNeedle
      ? commits.filter((c) => c.authorName.toLowerCase().includes(authorNeedle))
      : commits;
    return limit && limit > 0 ? filtered.slice(0, limit) : filtered;
  }

  const repoCwd =
    typeof flags["cwd"] === "string" ? path.resolve(cwd, flags["cwd"]) : cwd;
  const limit = typeof flags["limit"] === "string" ? Number(flags["limit"]) : undefined;

  return readGitLog({
    cwd: repoCwd,
    since: typeof flags["since"] === "string" ? flags["since"] : undefined,
    until: typeof flags["until"] === "string" ? flags["until"] : undefined,
    author: typeof flags["author"] === "string" ? flags["author"] : undefined,
    range: typeof flags["range"] === "string" ? flags["range"] : undefined,
    limit,
  });
}

export function runCli(argv: string[], io: CliIO = defaultIO): number {
  const cwd = io.cwd ?? process.cwd();
  const { positionals, flags } = parseArgv(argv);

  if (flags["cli-version"] === true || (positionals.length === 0 && flags["version"] === true)) {
    io.stdout(VERSION);
    return 0;
  }

  const command = positionals[0];
  if (!command || flags["help"] === true) {
    printHelp(io);
    return 0;
  }

  try {
    const commits = loadCommits(flags, cwd);

    switch (command) {
      case "standup": {
        if (flags["json"] === true) {
          io.stdout(JSON.stringify({ count: commits.length, commits }, null, 2));
          return 0;
        }
        const fmt = typeof flags["format"] === "string" ? flags["format"] : "markdown";
        if (fmt !== "markdown" && fmt !== "plain" && fmt !== "slack") {
          throw new Error(`Unsupported --format "${fmt}". Use markdown, plain, or slack.`);
        }
        const groupBy = typeof flags["group-by"] === "string" ? flags["group-by"] : "date";
        if (groupBy !== "date" && groupBy !== "author") {
          throw new Error(`Unsupported --group-by "${groupBy}". Use date or author.`);
        }
        io.stdout(generateStandup(commits, { format: fmt, groupBy }));
        return 0;
      }

      case "changelog": {
        if (flags["json"] === true) {
          io.stdout(JSON.stringify({ count: commits.length, commits }, null, 2));
          return 0;
        }
        io.stdout(
          generateChangelog(commits, {
            version: typeof flags["version"] === "string" ? flags["version"] : undefined,
            date: typeof flags["date"] === "string" ? flags["date"] : undefined,
            repoUrl: typeof flags["repo-url"] === "string" ? flags["repo-url"] : undefined,
            includeChores: flags["include-chores"] === true,
          })
        );
        return 0;
      }

      case "pr": {
        const diffStat =
          typeof flags["input"] !== "string" && typeof flags["range"] === "string"
            ? readGitDiffStat(
                flags["range"],
                typeof flags["cwd"] === "string" ? path.resolve(cwd, flags["cwd"]) : cwd
              )
            : undefined;
        if (flags["json"] === true) {
          io.stdout(JSON.stringify({ count: commits.length, diffStat, commits }, null, 2));
          return 0;
        }
        io.stdout(
          generatePrBrief(commits, {
            title: typeof flags["title"] === "string" ? flags["title"] : undefined,
            diffStat,
          })
        );
        return 0;
      }

      case "stats": {
        const stats = computeStats(commits);
        if (flags["json"] === true) {
          io.stdout(JSON.stringify(stats, null, 2));
        } else {
          io.stdout(formatStatsText(stats));
        }
        return 0;
      }

      default:
        io.stderr(`Error: unknown command "${command}". Run "gitbrief --help" for usage.`);
        return 2;
    }
  } catch (err) {
    io.stderr(`Error: ${(err as Error).message}`);
    return 2;
  }
}

function isExecutedDirectly(): boolean {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
}

if (isExecutedDirectly()) {
  process.exitCode = runCli(process.argv.slice(2));
}
