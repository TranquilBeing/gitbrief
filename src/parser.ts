import type { ParsedCommit, RawCommit } from "./types.js";

export const RECORD_SEP = "\x1e";
export const FIELD_SEP = "\x1f";
export const GIT_LOG_FORMAT = `%H${FIELD_SEP}%aI${FIELD_SEP}%an${FIELD_SEP}%ae${FIELD_SEP}%s${FIELD_SEP}%b${RECORD_SEP}`;

const CONVENTIONAL_HEADER =
  /^([a-zA-Z][a-zA-Z0-9_-]*)(?:\(([^)\r\n]+)\))?(!)?:\s+(.+)$/;

const ISSUE_REF_PATTERN = /(?:^|[\s(])(?:#(\d+)|(?:closes|fixes|resolves)\s+#(\d+))/gi;

/**
 * Extract unique issue / PR references like `#123` from commit subject and body.
 */
export function extractIssueRefs(subject: string, body = ""): string[] {
  const combined = `${subject}\n${body}`;
  const refs = new Set<string>();
  ISSUE_REF_PATTERN.lastIndex = 0;

  let match: RegExpExecArray | null = ISSUE_REF_PATTERN.exec(combined);
  while (match !== null) {
    const id = match[1] ?? match[2];
    if (id) refs.add(`#${id}`);
    match = ISSUE_REF_PATTERN.exec(combined);
  }
  return Array.from(refs).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

/**
 * Parse a raw commit into a Conventional Commit structure with breaking change and issue extraction.
 */
export function parseConventionalCommit(raw: RawCommit): ParsedCommit {
  const subject = raw.subject.trim();
  const body = raw.body.trim();
  const match = subject.match(CONVENTIONAL_HEADER);
  const breakingFooter = body.match(/^BREAKING[ -]CHANGE:\s*(.+)$/m);
  const issueRefs = extractIssueRefs(subject, body);

  if (!match) {
    return {
      ...raw,
      conventional: false,
      type: "other",
      scope: null,
      description: subject,
      breaking: Boolean(breakingFooter),
      breakingNote: breakingFooter?.[1]?.trim() ?? null,
      issueRefs,
    };
  }

  const type = (match[1] ?? "other").toLowerCase();
  const scope = match[2]?.trim() || null;
  const bang = match[3] === "!";
  const description = (match[4] ?? subject).trim();
  const breaking = bang || Boolean(breakingFooter);
  const breakingNote = breakingFooter?.[1]?.trim() ?? (bang ? description : null);

  return {
    ...raw,
    conventional: true,
    type,
    scope,
    description,
    breaking,
    breakingNote,
    issueRefs,
  };
}

/**
 * Parse git log text produced by GIT_LOG_FORMAT (`\x1e`/`\x1f`), pipe-delimited lines
 * (`hash|isoDate|author|email|subject`), or fallback `--oneline` format (`hash subject`).
 */
export function parseGitLogText(input: string): ParsedCommit[] {
  const normalized = input.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const rawCommits: RawCommit[] = [];

  if (normalized.includes(FIELD_SEP)) {
    const records = normalized.split(RECORD_SEP);
    for (const record of records) {
      const cleaned = record.trim();
      if (!cleaned) continue;
      const fields = cleaned.split(FIELD_SEP);
      const hash = (fields[0] ?? "").trim();
      if (!hash) continue;
      rawCommits.push({
        hash,
        shortHash: hash.slice(0, 7),
        date: (fields[1] ?? "").trim(),
        authorName: (fields[2] ?? "Unknown").trim(),
        authorEmail: (fields[3] ?? "").trim(),
        subject: (fields[4] ?? "").trim(),
        body: (fields[5] ?? "").trim(),
      });
    }
  } else {
    const lines = normalized.split("\n");
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.includes("|")) {
        const parts = line.split("|");
        if (parts.length >= 5) {
          const hash = (parts[0] ?? "").trim();
          rawCommits.push({
            hash,
            shortHash: hash.slice(0, 7),
            date: (parts[1] ?? "").trim(),
            authorName: (parts[2] ?? "Unknown").trim(),
            authorEmail: (parts[3] ?? "").trim(),
            subject: parts.slice(4).join("|").trim(),
            body: "",
          });
          continue;
        }
      }

      const oneline = line.match(/^([0-9a-f]{7,40})\s+(.+)$/i);
      if (oneline?.[1] && oneline[2]) {
        rawCommits.push({
          hash: oneline[1],
          shortHash: oneline[1].slice(0, 7),
          date: "",
          authorName: "Unknown",
          authorEmail: "",
          subject: oneline[2].trim(),
          body: "",
        });
      }
    }
  }

  return rawCommits.map(parseConventionalCommit);
}
