# @heyhuynhgiabuu/pi-search

[![Version](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/heyhuynhgiabuu/pi-search/main/package.json&query=%24.version&label=version&style=for-the-badge)](https://github.com/heyhuynhgiabuu/pi-search/blob/main/package.json)
[![CI](https://img.shields.io/github/actions/workflow/status/heyhuynhgiabuu/pi-search/ci.yml?branch=main&label=CI&style=for-the-badge)](https://github.com/heyhuynhgiabuu/pi-search/actions/workflows/ci.yml)
[![Versioning](https://img.shields.io/badge/versioning-Changesets-7C3AED?style=for-the-badge)](https://github.com/changesets/changesets)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

Eight research tools for the Pi coding agent: `websearch`, `codesearch`, `context7`, `deepwiki`, `web_fetch`, `get_fetch_content`, `firecrawl_scrape`, `firecrawl_crawl`.

- **Zero-config by default** — works with no API key via the Exa MCP server
- **Full feature access when configured** — set `EXA_API_KEY` to unlock `searchType: deep`, `recencyFilter`, `domainFilter`, `highlights` etc. via direct REST
- **Disable any tool** you don't need via `disabledTools` config
- **Coded errors** for reliable model reasoning on failure
- **Streaming progress** for multi-query research

## Install

```bash
pi install npm:@heyhuynhgiabuu/pi-search
```

That's it. No API key required.

If you also use [pi-web-access](https://github.com/nicobailon/pi-web-access), see [Coexistence with pi-web-access](#coexistence-with-pi-web-access) below.

## Pi Roam

The same package is also a [Pi Roam](https://pi.dev/roam) plugin repository (`roam/`, plugin name `work.search`). It
gives Roam's agents `websearch` and `web_fetch` (namespace `work__search__tools`), built from this extension's HTTP
modules and reading the same `~/.pi/pi-search.json` and keys. In Roam, Settings shows one switch per tool. The other
six tools, `includeContent` and the stored fetch content are not ported.

```bash
# from a checkout (before a release includes roam/); the published package works the same way
npm install && npm run build
pi-roam plugin install <path to your pi-search checkout>
```

See [roam/README.md](roam/README.md) for how the tools work and how to run their tests.

## Tools

| Tool                | Purpose                             | When to use                                                                                                                                               |
| ------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `websearch`         | Search the external web             | Exa discovery; `includeContent: true` fetches up to 5 result URLs for `get_fetch_content` when that tool is enabled. Not for local files or repositories. |
| `codesearch`        | Search external code/docs           | Looking for external API references, library patterns, and implementation examples; not for the local workspace.                                          |
| `context7`          | Up-to-date library docs             | Fetch current documentation for a library: required `libraryName: "react"`, optional `topic: "hooks"`.                                                    |
| `deepwiki`          | Ask about a public GitHub repo      | `repoName: "facebook/react"`, `question: "How does the reconciler work?"`.                                                                                |
| `web_fetch`         | Extract readable content from a URL | HTML, **PDF text** (no OCR), GitHub API; disk cache `~/.pi/pi-search-fetch-cache/` (7d).                                                                  |
| `get_fetch_content` | Read stored fetch body              | `fetchId` or `list: true`. Session JSONL (1h) + disk cache (7d).                                                                                          |
| `firecrawl_scrape`  | Scrape a single URL via Firecrawl   | Get clean Markdown from any public page. Uses Firecrawl rendering engine.                                                                                 |
| `firecrawl_crawl`   | Crawl a website via Firecrawl       | Collect multiple pages from a site. Polls async job to completion. Supports path filters and pagination. ⚠ Consumes credits.                              |

## Configuration

Optional. Create `~/.pi/pi-search.json`:

```json
{
	"exaApiKey": "your-exa-api-key",
	"parallelApiKey": "your-parallel-api-key",
	"searchProvider": "parallel",
	"braveApiKey": "your-brave-api-key",
	"firecrawlApiKey": "your-firecrawl-api-key",
	"disabledTools": ["codesearch"],
	"mcpTimeoutMs": 30000,
	"ssrf": {
		"allowRanges": ["198.18.0.0/15"]
	}
}
```

`ssrf.allowRanges` exempts IPv4 CIDRs from the `web_fetch` SSRF guard (e.g. TUN fake-IP VPNs). `0.0.0.0/0` is rejected.

Or set environment variables:

```bash
export EXA_API_KEY=your-key
export PARALLEL_API_KEY=your-key      # optional; use Parallel (api.parallel.ai) for websearch
export PI_SEARCH_PROVIDER=parallel    # exa | parallel; default: exa if EXA_API_KEY is set, else parallel if PARALLEL_API_KEY is set
export BRAVE_API_KEY=your-brave-key   # optional; failover (free key: https://brave.com/search/api/)
export FIRECRAWL_API_KEY=your-key     # optional; required for firecrawl_scrape and firecrawl_crawl
export PI_SEARCH_DISABLED_TOOLS=codesearch,deepwiki
export PI_SEARCH_USE_REST=true        # force direct REST (default: false; auto-enabled when EXA_API_KEY is set)
export PI_SEARCH_CONFIG_PATH=/path/to/config.json
```

**Parallel provider (`websearch` only).** `searchType` maps to Parallel modes (`instant`→`turbo`, `auto`/`neural`→`fast`, `deep*`→`advanced`). domain filters become `source_policy`, and `startPublishedDate`/`recencyFilter` become `after_date`. `endPublishedDate` has no Parallel equivalent and is ignored. `codesearch` still uses Exa. Parallel's free tier is not zero-data-retention; check your data policy first.

Resolution order (highest priority first):

1. environment variables
2. `~/.pi/pi-search.json` (or `PI_SEARCH_CONFIG_PATH`)
3. defaults

## Direct REST vs MCP

`websearch` and `codesearch` choose their provider at execution time:

- If `EXA_API_KEY` is set (or `PI_SEARCH_USE_REST=true`), they call `https://api.exa.ai/search` directly. This unlocks the full Exa feature surface.
- Otherwise they fall back to `https://mcp.exa.ai/mcp` (the public MCP server, no key required). Feature set is narrower.

`context7`, `deepwiki`, `web_fetch`, `firecrawl_scrape`, and `firecrawl_crawl` always use their respective providers regardless.

## Architecture

```
src/
├── index.ts          # extension entrypoint, wires the 8 tools
├── config.ts         # env + ~/.pi/pi-search.json resolution
├── errors.ts         # coded errors (validation_error, mcp_error, …)
├── types.ts          # shared types
├── mcp/client.ts     # JSON-RPC 2.0 MCP client
├── exa/client.ts     # direct REST client for api.exa.ai
├── exa/params.ts     # parameter normalization
├── fetch/            # web_fetch pipeline (html, github, jina, ssrf)
└── tools/            # one file per tool + shared citations.ts
```

See `AGENTS.md` for the change map.

## Roadmap

Planned work (fetch fallbacks, GitHub URL routing, SSRF/proxy options, large-content retrieval) is in [`docs/ROADMAP.md`](docs/ROADMAP.md). Rationale and rejected alternatives are in [`.pi/artifacts/DECISIONS.md`](.pi/artifacts/DECISIONS.md).

## Agent workflow (Pi)

The research tools target public external resources. Use Pi's local tools (`read`, `bash`, `find`, and `grep`) for local files and repository searches.

- **Discover:** `websearch` (Exa deep modes) → `web_fetch` or `includeContent: true` on search → `get_fetch_content` with `fetchId` or `list: true`.
- **Libraries / repos:** `context7`, `codesearch`, `deepwiki`; GitHub URLs in `web_fetch` use the API (`GITHUB_TOKEN`, `GH_TOKEN`, or `gh auth token`).
- **Doc site roots:** `web_fetch` on `https://example.com/` may load `/llms.txt` when present.
- **Brave:** Used only when the primary provider (Exa or Parallel) fails if `BRAVE_API_KEY` / `braveApiKey` is set (also reads `~/.config/ketch/config.json` → `brave_api_key` if unset).

Optional config: `urlRewrites` (`[{ "match": "...", "replace": "..." }]`), `githubToken`, `ssrf.allowRanges`.

## Coexistence with pi-web-access

[pi-web-access](https://github.com/nicobailon/pi-web-access) covers general web search (`web_search`), rich fetch (GitHub clone, video, PDF, anti-bot fallbacks), and optional search curation. pi-search focuses on **Exa deep discovery**, **codesearch**, **context7**, **deepwiki**, and a minimal **web_fetch**.

If you use both, disable overlapping tools to avoid duplicate calls and confused tool choice:

- Prefer pi-search for `websearch`, `codesearch`, `context7`, `deepwiki`.
- Prefer pi-web-access for heavy fetch and multimedia; set `"webSearch": { "enabled": false }` in `~/.pi/web-search.json` if you only want its fetch tools, **or** add `websearch` / `web_fetch` to pi-search `disabledTools`.

Details: coexistence table in [`docs/ROADMAP.md`](docs/ROADMAP.md#coexistence-with-pi-web-access).

## Development

```bash
make install        # npm ci
make check          # oxfmt --check + oxlint + tsc + vitest --coverage
make test           # vitest
make build          # tsc → dist/
make format         # oxfmt
make lint           # oxlint
make typecheck      # tsc --noEmit
make release-dry-run
make version-packages
make release
```

## License

MIT
