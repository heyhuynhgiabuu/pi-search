// The search tools with an agent on a faux model (`testHarness`): a script searches through a stubbed Exa response
// and fetches a local page through the config's SSRF allow list. The config file is a temporary one, never the
// person's `~/.pi/pi-search.json`.

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

const EXA_KEY = "test-exa-key";

let t: TestServer;

let h: TestHarness;

let folder: string;

let page: Server;

let pagePort: number;

let savedConfigPath: string | undefined;

let savedEnv: Record<string, string | undefined>;

let savedFetch: typeof fetch;

let exaRequests: { url: string; apiKey: string | null }[];

let pageRequests: string[];

before(async () => {
	page = createServer((req, res) => {
		pageRequests.push(req.url ?? "");

		if (req.url === "/big") {
			res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
			res.end("x".repeat(40_000));

			return;
		}

		res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
		const body = "Roam keeps every session on one Pi. ".repeat(40);
		res.end(
			`<!doctype html><html><head><title>Local Test Page</title></head><body><article><h1>Hello</h1><p>${body}</p></article></body></html>`,
		);
	});
	await new Promise<void>((resolve) => page.listen(0, "127.0.0.1", resolve));
	const address = page.address();
	assert(address !== null && address instanceof Object);
	pagePort = address.port;
});

after(() => new Promise<void>((resolve, reject) => page.close((error) => (error ? reject(error) : resolve()))));

const OVERRIDDEN_ENV = [
	"EXA_API_KEY",
	"PARALLEL_API_KEY",
	"BRAVE_API_KEY",
	"FIRECRAWL_API_KEY",
	"GITHUB_TOKEN",
	"GH_TOKEN",
	"PI_SEARCH_PROVIDER",
	"PI_SEARCH_DISABLED_TOOLS",
	"PI_SEARCH_USE_REST",
];

beforeEach(async () => {
	savedConfigPath = process.env.PI_SEARCH_CONFIG_PATH;
	savedEnv = {};

	for (const name of OVERRIDDEN_ENV) {
		savedEnv[name] = process.env[name];
		delete process.env[name];
	}

	savedFetch = globalThis.fetch;
	exaRequests = [];
	pageRequests = [];
	folder = mkdtempSync(join(tmpdir(), "pi-search-roam-"));
	const configPath = join(folder, "pi-search.json");
	writeFileSync(
		configPath,
		JSON.stringify({
			apiKey: EXA_KEY,
			searchProvider: "exa",
			ssrf: { allowRanges: ["127.0.0.1/32"] },
		}),
	);
	process.env.PI_SEARCH_CONFIG_PATH = configPath;

	globalThis.fetch = async (input, init) => {
		const url = input instanceof Request ? input.url : input instanceof URL ? input.toString() : input;

		if (new URL(url).hostname === "api.exa.ai") {
			exaRequests.push({ url, apiKey: new Headers(init?.headers).get("x-api-key") });

			return new Response(
				JSON.stringify({
					requestId: "req-1",
					costDollars: { total: 0.001 },
					results: [
						{
							title: "Roam docs",
							url: "https://pi.dev/roam",
							publishedDate: "2026-01-02",
							highlights: ["Pi Roam is here."],
						},
					],
				}),
				{ status: 200, headers: { "content-type": "application/json" } },
			);
		}

		return savedFetch(input, init);
	};

	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
});

afterEach(async () => {
	globalThis.fetch = savedFetch;

	if (savedConfigPath === undefined) delete process.env.PI_SEARCH_CONFIG_PATH;
	else process.env.PI_SEARCH_CONFIG_PATH = savedConfigPath;

	for (const [name, value] of Object.entries(savedEnv)) {
		if (value === undefined) delete process.env[name];
		else process.env[name] = value;
	}

	rmSync(folder, { recursive: true, force: true });

	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

it("searches through Exa with the config key and answers the rendered results", async () => {
	const code = 'return await tools.work__search__tools__websearch({ query: "pi roam", numResults: 1 });';
	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Searched.")]),
	]);
	const asked = await h.ask("Search for Pi Roam.", context);
	assert.equal(asked.status, "done");
	const raw = h.results()[0]!.text;
	// SAFETY: the script returned the tool's `{ text }` object; code mode put that JSON in the result's text.
	const answer = JSON.parse(raw.slice(raw.indexOf("{"))) as { text: string };
	assert.match(answer.text, /## Query: pi roam/);
	assert.match(answer.text, /Roam docs/);
	assert.match(answer.text, /https:\/\/pi\.dev\/roam/);
	assert.match(answer.text, /Pi Roam is here\./);
	assert.equal(exaRequests.length, 1);
	assert.equal(exaRequests[0]!.apiKey, EXA_KEY);
});

it("fetches a local page through the SSRF allow list and answers its text", async () => {
	const code = `return await tools.work__search__tools__web_fetch({ url: "http://127.0.0.1:${pagePort}/page" });`;
	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Fetched.")]),
	]);
	const asked = await h.ask("Read the page.", context);
	assert.equal(asked.status, "done");
	const raw = h.results()[0]!.text;
	// SAFETY: the script returned the tool's `{ text, url, truncated }` object; code mode put that JSON in the result's text.
	const answer = JSON.parse(raw.slice(raw.indexOf("{"))) as { text: string; url: string; truncated: boolean };
	assert.match(answer.text, /# Local Test Page/);
	assert.match(answer.text, /Hello/);
	assert.match(answer.text, /Roam keeps every session on one Pi\./);
	assert.equal(answer.url, `http://127.0.0.1:${pagePort}/page`);
	assert.equal(answer.truncated, false);
	assert.deepEqual(pageRequests, ["/page"]);
});

it("answers a failed search with the message once", async () => {
	const code =
		'try { await tools.work__search__tools__websearch({}); return "no error"; } catch (error) { return String(error); }';

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Failed.")]),
	]);
	const asked = await h.ask("Search without a query.", context);
	assert.equal(asked.status, "done");
	const raw = h.results()[0]!.text;
	assert.match(raw, /Provide query or queries/);
	assert.equal(raw.includes("Error: Error:"), false);
});

it("honours maxOutputChars past the 30,000 default", async () => {
	const code =
		`const page = await tools.work__search__tools__web_fetch({ url: "http://127.0.0.1:${pagePort}/big", maxOutputChars: 40000 }); ` +
		`return { length: page.text.length, truncated: page.truncated };`;

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Fetched.")]),
	]);
	const asked = await h.ask("Read the big page.", context);

	assert.equal(asked.status, "done");

	const raw = h.results()[0]!.text;
	// SAFETY: the script returned its `{ length, truncated }` object; code mode put that JSON in the result's text.
	const answer = JSON.parse(raw.slice(raw.indexOf("{"))) as { length: number; truncated: boolean };

	assert.equal(answer.length, 40_000);
	assert.equal(answer.truncated, false);
	assert.deepEqual(pageRequests, ["/big"]);
});
