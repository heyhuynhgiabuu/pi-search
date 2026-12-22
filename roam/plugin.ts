// The maker of the plugin's names, each `work.search.<short>`; every file declaring a name imports it, no cycle.

import { plugin } from "@earendil-works/pi-roam/v1";

export const searchPlugin = plugin("work.search");
