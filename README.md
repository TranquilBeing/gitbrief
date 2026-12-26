# gitbrief

Zero-dependency TypeScript CLI and Node.js library that turns raw `git log` history into crisp daily standup updates, Keep-a-Changelog release notes, structured Pull Request briefs, and repository commit analytics.

## Features

- **Keep-a-Changelog release notes** — parses Conventional Commits v1.0.0 (`feat`, `fix`, `perf`, `refactor`, `docs`, scopes, `!` breaking markers, and `BREAKING CHANGE:` footers) into clean Markdown grouped by section.
- **Standup briefs** — generate daily or per-author standup summaries in Markdown, Slack-formatted bullets, or plain text.
- **PR description generator** — summarizes branch commits, scopes, breaking changes, linked `#issue` references, and `git diff --shortstat` metrics into a ready-to-paste PR body.
- **Repository analytics** — computes Conventional Commit adherence, breakdown by commit type, top scopes, top contributors, active days, and busiest weekday.
- **Flexible inputs** — reads directly from any local Git repository (`git log`) or from saved/piped log files (`--input`) with `--json` output on every command.

## Quick Start

```bash
npm install
npm run build
node dist/cli.js --help
```

Or link globally:

```bash
npm link
gitbrief standup --since "24 hours ago"
```

## CLI Usage

### Daily standup update

```bash
gitbrief standup --since "24 hours ago"
gitbrief standup --since "7 days ago" --format slack --group-by author
```

### Release changelog

```bash
gitbrief changelog --version v1.2.0 --range v1.1.0..HEAD
gitbrief changelog --version v1.2.0 --repo-url https://github.com/TranquilBeing/gitbrief --include-chores
```

### Pull Request brief

```bash
gitbrief pr --range main..HEAD
gitbrief pr --range main..HEAD --title "feat(auth): migrate to JWT sessions"
```

### Repository statistics

```bash
gitbrief stats --since "30 days ago"
gitbrief stats --since "90 days ago" --json
```

### Reading from an exported log file

```bash
git log --pretty=format:"%H|%aI|%an|%ae|%s" -n 50 > commits.log
gitbrief changelog --input commits.log --version v2.0.0
```

## Programmatic API

```ts
import { readGitLog, generateChangelog, generateStandup, computeStats } from "gitbrief";

const commits = readGitLog({ since: "7 days ago" });
console.log(generateStandup(commits, { format: "markdown" }));
console.log(generateChangelog(commits, { version: "v1.0.0" }));
console.log(computeStats(commits));
```

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

MIT © [Yohan K (@TranquilBeing)](./LICENSE)
