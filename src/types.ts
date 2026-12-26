export interface RawCommit {
  hash: string;
  shortHash: string;
  date: string;
  authorName: string;
  authorEmail: string;
  subject: string;
  body: string;
}

export interface ParsedCommit extends RawCommit {
  conventional: boolean;
  type: string;
  scope: string | null;
  description: string;
  breaking: boolean;
  breakingNote: string | null;
  issueRefs: string[];
}

export interface GitQueryOptions {
  cwd?: string;
  since?: string;
  until?: string;
  author?: string;
  range?: string;
  limit?: number;
}

export interface ChangelogOptions {
  version?: string;
  date?: string;
  includeHash?: boolean;
  includeChores?: boolean;
  repoUrl?: string;
}

export interface StandupOptions {
  format?: "markdown" | "plain" | "slack";
  groupBy?: "date" | "author";
}

export interface PrBriefOptions {
  title?: string;
  baseBranch?: string;
  diffStat?: string;
}

export interface RepoStats {
  totalCommits: number;
  conventionalCommits: number;
  conventionalPercent: number;
  breakingChanges: number;
  byType: Record<string, number>;
  topScopes: Array<{ scope: string; count: number }>;
  topAuthors: Array<{ author: string; commits: number }>;
  activeDays: number;
  busiestWeekday: string | null;
}
