import { describe, expect, it } from "vitest";
import {
  extractIssueRefs,
  FIELD_SEP,
  parseConventionalCommit,
  parseGitLogText,
  RECORD_SEP,
} from "../src/parser.js";

describe("gitbrief parser", () => {
  it("parses conventional commits with scopes, breaking markers, footers, and issues", () => {
    const commit = parseConventionalCommit({
      hash: "abcdef1234567890",
      shortHash: "abcdef1",
      date: "2026-10-12T09:15:00Z",
      authorName: "Yohan K",
      authorEmail: "yohan@example.com",
      subject: "feat(auth)!: switch session storage to JWT (closes #42)",
      body: "BREAKING CHANGE: Legacy cookie sessions are no longer accepted.\nFixes #99",
    });

    expect(commit.conventional).toBe(true);
    expect(commit.type).toBe("feat");
    expect(commit.scope).toBe("auth");
    expect(commit.breaking).toBe(true);
    expect(commit.breakingNote).toBe("Legacy cookie sessions are no longer accepted.");
    expect(commit.issueRefs).toEqual(["#42", "#99"]);
  });

  it("parses structured git log stream, pipe-delimited logs, and oneline logs", () => {
    const structured =
      `1111111aaaa${FIELD_SEP}2026-10-10T10:00:00Z${FIELD_SEP}Alice${FIELD_SEP}a@example.com${FIELD_SEP}feat(cli): add stats command${FIELD_SEP}${RECORD_SEP}` +
      `2222222bbbb${FIELD_SEP}2026-10-11T12:00:00Z${FIELD_SEP}Bob${FIELD_SEP}b@example.com${FIELD_SEP}fix: handle empty range${FIELD_SEP}${RECORD_SEP}`;

    const parsedStructured = parseGitLogText(structured);
    expect(parsedStructured).toHaveLength(2);
    expect(parsedStructured[0]?.scope).toBe("cli");
    expect(parsedStructured[1]?.type).toBe("fix");

    const pipeLog = [
      "3333333cccc|2026-10-12T08:00:00Z|Yohan|y@example.com|perf(parser): avoid redundant regex alloc",
      "4444444dddd|2026-10-12T09:00:00Z|Yohan|y@example.com|Update README notes",
    ].join("\n");
    const parsedPipe = parseGitLogText(pipeLog);
    expect(parsedPipe).toHaveLength(2);
    expect(parsedPipe[0]?.type).toBe("perf");
    expect(parsedPipe[1]?.conventional).toBe(false);

    const oneline = "5555555 docs(api): document CLI flags";
    const parsedOne = parseGitLogText(oneline);
    expect(parsedOne[0]?.type).toBe("docs");
  });

  it("extracts deduplicated sorted issue references", () => {
    expect(extractIssueRefs("fix: resolve #12 and #3", "Closes #12")).toEqual(["#3", "#12"]);
  });
});
