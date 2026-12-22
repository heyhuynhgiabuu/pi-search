// The agents' search tools' installed names (`work__search__tools__websearch`, `work__search__tools__web_fetch`). Data only.

import { agentTool } from "@earendil-works/pi-roam/v1";
import { SearchToolsKind } from "./contract.ts";

export const SEARCH_WEBSEARCH = agentTool(SearchToolsKind.name, "websearch");

export const SEARCH_WEB_FETCH = agentTool(SearchToolsKind.name, "web_fetch");
