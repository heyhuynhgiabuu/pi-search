// The plugin's texts people see: its tools kind's title and one row per switch in Settings.

import { searchPlugin } from "./plugin.ts";

export const messages = searchPlugin.messages({
	en: {
		kindTitle: "Web search",
		toolsNote: "Agents can search the web and read a page's text with the pi-search keys and config.",
		toolsHidden: "Disabled here: agents here and below get no web search tools.",
		toolWebsearch: "Search the web",
		toolWebFetch: "Read a web page",
	},
	de: {
		kindTitle: "Websuche",
		toolsNote: "Agenten können mit den pi-search-Schlüsseln und -Einstellungen das Web durchsuchen und Seiten lesen.",
		toolsHidden: "Hier deaktiviert: Agenten hier und darunter bekommen keine Websuchwerkzeuge.",
		toolWebsearch: "Das Web durchsuchen",
		toolWebFetch: "Eine Webseite lesen",
	},
});
