// The plugin's worker facet: the search tools (`work__search__tools__websearch`, `work__search__tools__web_fetch`), each
// behind its switch in the `work__search__tools` namespace, and the kind's own make, config and switch tools.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { SEARCH_SWITCHES, SearchToolsKind } from "./contract.ts";
import { SEARCH_DESCRIPTION, SEARCH_INSTRUCTIONS, searchTools } from "./tools.ts";

export default defineFacet((_host, self) => {
	switchedTools(self, SearchToolsKind, searchTools());
	switchesTools(self, SearchToolsKind, {
		description: SEARCH_DESCRIPTION,
		instructions: SEARCH_INSTRUCTIONS,
		names: SEARCH_SWITCHES,
		seed: "Web search",
	});
});
