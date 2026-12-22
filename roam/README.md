# Web search

Web search and page fetching for Pi Roam's agents, using the same configuration as the Pi CLI extension: the keys and
providers in `~/.pi/pi-search.json` (or `EXA_API_KEY`, `PARALLEL_API_KEY`, `BRAVE_API_KEY`), resolved at each call.

## What it adds

- **The search tools** (namespace `work__search__tools`, behind code mode): given through the web search tools thing
  in effect (`work.search.tools`, one of the agent tools, seeded in Pi), one switch per tool and `manage`. Code mode
  lists the namespace in one line; `api("work__search__tools")` explains it.
  - `work__search__tools__websearch({ query?, queries?, numResults?, searchType?, ... })`: open-web search through
    Exa or Parallel REST, Exa MCP when there is no key, and Brave as fallback. Answers `{ text }`; the structured results
    and parameters are in `details`.
  - `work__search__tools__web_fetch({ url, maxOutputChars? })`: reads one http(s) URL (HTML through Readability, JSON,
    plain text, PDF through `unpdf`, or a GitHub file) with pi-search's SSRF guard and URL rewrites. Answers
    `{ text, url, truncated }`.

## Rules

- The tools run in the worker on the Pi's machine, with the Pi server user's environment and home file. A session
  whose location is another machine still searches and fetches from the Pi host.
- Keys are not written to `details` (URLs and parameters are); errors carry pi-search's stable
  `{ error: { code, message } }` shape.
- The file's `disabledTools` is not used in Roam: each tool's switch in Settings replaces it.

## Develop

```bash
npm run build
PI_ROAM_MODULES=<node_modules that holds @earendil-works/pi-roam> PI_ROAM_NODE=<node 26 binary> npm run test:roam
```

The repo keeps `@earendil-works/pi-roam` as an optional peer only, so a Pi CLI install does not pull Roam; the test
script links an installed copy (Node 26.15.1 or newer). `pi-roam plugin check` warns about the root `tsconfig.json` and
missing devDependency for that reason: the Roam compiler options are in `roam/tsconfig.json`.

## More

The tools import the extension's compiled modules from `dist/` (`npm run build` after editing `src/`). The plugin
repository is this package: `chord.plugins` names `roam`, and `chord.external` keeps `unpdf` (its dynamic PDF engine) and
`linkedom` (whose optional `canvas` would not resolve) installed beside the bundled script.
