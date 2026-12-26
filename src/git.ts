import { execFileSync } from "node:child_process";
import { GIT_LOG_FORMAT, parseGitLogText } from "./parser.js";
import type { GitQueryOptions, ParsedCommit } from "./types.js";

/**
 * Check whether the `git` executable is available on PATH.
 */
export function isGitAvailable(): boolean {
  try {
    execFileSync("git", ["--version"], {
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Run `git log` safely via `execFileSync` (no shell interpolation) and return parsed commits.
 */
export function readGitLog(options: GitQueryOptions = {}): ParsedCommit[] {
  const args = ["log", `--pretty=format:${GIT_LOG_FORMAT}`];

  if (options.since) args.push(`--since=${options.since}`);
  if (options.until) args.push(`--until=${options.until}`);
  if (options.author) args.push(`--author=${options.author}`);
  if (options.limit !== undefined && options.limit > 0) {
    args.push(`-n`, String(options.limit));
  }
  if (options.range) {
    args.push(options.range);
  }

  try {
    const output = execFileSync("git", args, {
      cwd: options.cwd ?? process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    });
    return parseGitLogText(output);
  } catch (err) {
    const error = err as NodeJS.ErrnoException & { stderr?: string };
    if (error.code === "ENOENT") {
      throw new Error(
        "git executable not found on PATH. Install git or pass commit history with --input <file>."
      );
    }
    const detail = error.stderr?.trim() || error.message;
    throw new Error(`Failed to read git log: ${detail}`);
  }
}

/**
 * Read a short diff summary (`git diff --shortstat`) for a commit range, if available.
 */
export function readGitDiffStat(range: string, cwd = process.cwd()): string | undefined {
  try {
    const output = execFileSync("git", ["diff", "--shortstat", range], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    }).trim();
    return output || undefined;
  } catch {
    return undefined;
  }
}
