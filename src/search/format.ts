import type { ExaQueryRun } from "../types.js";

/** Renders search runs as the Markdown text both the Pi CLI tool and the Pi Roam tool return to the model. */
export function renderWebsearchOutput(runs: ExaQueryRun[]): string {
	const sections: string[] = [];

	for (const run of runs) {
		sections.push(`## Query: ${run.query}`);

		if (run.results.length === 0) {
			sections.push("No results.");
			continue;
		}

		for (const [i, r] of run.results.entries()) {
			const highlight = r.highlights[0] ?? r.summary ?? r.text ?? "";
			sections.push(`${i + 1}. **${r.title}**`);
			sections.push(`   ${r.url}`);

			if (r.publishedDate) sections.push(`   Published: ${r.publishedDate}`);

			if (highlight) sections.push(`   ${highlight}`);
			sections.push("");
		}
	}

	return sections.join("\n").trim();
}
