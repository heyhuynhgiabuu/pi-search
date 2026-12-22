// The search tools kind (`work.search.tools`): whether a session's agents get `websearch` and `web_fetch`, one switch
// each. Data only: every facet imports it.

import type { IdOf } from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { searchPlugin } from "./plugin.ts";

export const SEARCH_SWITCHES = ["websearch", "web_fetch"] as const;

export const SearchToolsKind = searchPlugin.thing("tools", toolSwitches(SEARCH_SWITCHES, "Web search"));

export type SearchToolsId = IdOf<typeof SearchToolsKind>;
