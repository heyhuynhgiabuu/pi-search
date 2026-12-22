// The agents' web tools: `work__search__tools__websearch` and `work__search__tools__web_fetch`. They read the same config
// (`~/.pi/pi-search.json`, environment variables) as the Pi CLI extension, resolved at each call, and call the
// extension's own HTTP modules from `dist/` so both hosts share one implementation.

import { arr, bool, described, int, obj, oneOf, opt, str, type JsonObject } from "@earendil-works/pi-roam/v1";
import { defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { resolveConfig } from "../dist/config.js";
import { type PiSearchError, toPiSearchError } from "../dist/errors.js";
import { normalizeExaParams } from "../dist/exa/params.js";
import { WEB_FETCH_INLINE_MAX_CHARS } from "../dist/fetch/content-store.js";
import { resolveUrlContent } from "../dist/fetch/resolve-content.js";
import { renderWebsearchOutput } from "../dist/search/format.js";
import { runWebsearchQueries } from "../dist/search/run-websearch.js";
import type { ExaQueryRun, ToolDetails } from "../dist/types.js";
import { SEARCH_WEB_FETCH, SEARCH_WEBSEARCH } from "./tool-names.ts";

export const SEARCH_DESCRIPTION =
	"Web search and page fetching: current facts and citations from the web, and the readable text of one URL.";

export const SEARCH_INSTRUCTIONS =
	"websearch searches the web (Exa, Parallel or Brave; keys in ~/.pi/pi-search.json or the environment). " +
	"web_fetch reads one http(s) URL and returns its text, cut at maxOutputChars (default 30,000). " +
	"Use websearch for facts and citations and web_fetch for a URL the person or a search result named.";

const MAX_OUTPUT_CHARS_LIMIT = 200_000;

export function searchTools() {
	return [websearchTool(), webFetchTool()];
}

function websearchTool() {
	return defineTool({
		name: SEARCH_WEBSEARCH,
		description:
			"Search the external web (Exa or Parallel, with Brave fallback) for current facts, source URLs and " +
			"external references. Give `query` or `queries`. Use only for web research or citations, not for " +
			"greetings, local files or the repository. Answers `{ text }`.",
		parameters: obj({
			query: opt(described(str(), "Single search query.")),
			queries: opt(described(arr(str()), "Multiple queries searched sequentially.")),
			numResults: opt(described(int({ min: 1, max: 10 }), "Results per query (default 5, max 10).")),
			searchType: opt(
				described(
					oneOf("auto", "neural", "instant", "deep", "deep-reasoning", "deep-max"),
					"Exa search mode (default auto).",
				),
			),
			recencyFilter: opt(
				described(
					oneOf("day", "week", "month", "year"),
					"Filter for fresh results by relative time window; not with the date bounds.",
				),
			),
			startPublishedDate: opt(described(str(), "ISO date or datetime lower bound, such as 2026-03-01.")),
			endPublishedDate: opt(described(str(), "ISO date or datetime upper bound.")),
			domainFilter: opt(
				described(arr(str()), "Domain shortcuts: a domain to include, or one prefixed with - to exclude."),
			),
			includeDomains: opt(described(arr(str()), "Explicit domains to include.")),
			excludeDomains: opt(described(arr(str()), "Explicit domains to exclude.")),
			highlightsMaxCharacters: opt(
				described(int({ min: 200, max: 4000 }), "Maximum characters for highlights (default 800)."),
			),
		}),
		structuredOutputSchema: obj({ text: str() }),
		replay: "safe",
		execute: async (args, _api, context) => {
			try {
				const config = resolveConfig();
				const effectiveParams = normalizeExaParams(args);
				const { runs, provider } = await runWebsearchQueries(config, effectiveParams, context.abortSignal, undefined);

				const queryRuns: ExaQueryRun[] = runs.map(({ query, requestId, costDollars, results }) => ({
					query,
					requestId,
					costDollars,
					results,
				}));

				const text = renderWebsearchOutput(queryRuns).trim();

				const details = toJson({
					provider,
					effectiveParams,
					queries: queryRuns,
					failover: provider === "brave",
				});

				return { output: [{ type: "text" as const, text }], structuredOutput: { text }, details };
			} catch (error) {
				return errorResult(toPiSearchError(error));
			}
		},
	});
}

function webFetchTool() {
	return defineTool({
		name: SEARCH_WEB_FETCH,
		description:
			"Read a specific public URL (http or https) chosen by the person or websearch and return its readable " +
			"text: HTML (Readability or a plain strip), JSON, plain text, PDF or a GitHub file. Not for greetings, " +
			"local files or the repository. Large bodies are cut in the answer; `maxOutputChars` sets the cut. " +
			"Answers `{ text, url, truncated }`.",
		parameters: obj({
			url: described(str(), "The URL to fetch (must be http:// or https://)."),
			maxOutputChars: opt(
				described(
					int({ min: 1000, max: MAX_OUTPUT_CHARS_LIMIT }),
					`Maximum characters to return inline (default ${WEB_FETCH_INLINE_MAX_CHARS}, max ${MAX_OUTPUT_CHARS_LIMIT}).`,
				),
			),
		}),
		structuredOutputSchema: obj({ text: str(), url: str(), truncated: bool() }),
		replay: "safe",
		execute: async (args, _api, context) => {
			try {
				const config = resolveConfig();

				const resolved = await resolveUrlContent(args.url, config, {
					signal: context.abortSignal,
					maxOutputChars: MAX_OUTPUT_CHARS_LIMIT,
				});

				const inlineLimit = args.maxOutputChars ?? WEB_FETCH_INLINE_MAX_CHARS;
				const truncatedInline = resolved.text.length > inlineLimit;

				const inlineBody = truncatedInline
					? `${resolved.text.slice(0, inlineLimit)}\n\n[truncated — ${resolved.text.length} chars total]`
					: resolved.text;

				const header = resolved.title ? `# ${resolved.title}\n\n` : "";
				const text = `${header}${inlineBody}`;
				const truncated = truncatedInline || resolved.truncated;

				const details = toJson({
					url: resolved.url,
					title: resolved.title,
					contentType: resolved.contentType,
					status: resolved.status,
					extraction: resolved.extraction,
					truncated,
					charCount: resolved.text.length,
				});

				return {
					output: [{ type: "text" as const, text }],
					structuredOutput: { text, url: resolved.url, truncated },
					details,
				};
			} catch (error) {
				return errorResult(toPiSearchError(error));
			}
		},
	});
}

function errorResult(failure: PiSearchError) {
	return {
		output: [{ type: "text" as const, text: failure.message }],
		isError: true as const,
		details: toJson({ error: failure.toJSON() }),
	};
}

// Details cross Chord's store as strict JSON: drops undefined fields a search result leaves out.
function toJson(value: ToolDetails): JsonObject {
	const parsed: unknown = JSON.parse(JSON.stringify(value));

	// SAFETY: JSON.parse returned strict JSON (null, primitives, arrays, plain objects) for a JSON-serializable input.
	return parsed as JsonObject;
}
