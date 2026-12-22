#!/usr/bin/env bash
# Runs the Roam plugin's tests on a temporary copy of the repository against an installed Pi Roam.
# Usage: PI_ROAM_MODULES=<folder that holds @earendil-works/pi-roam> PI_ROAM_NODE=<node 26 binary> roam/scripts/test.sh
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
: "${PI_ROAM_MODULES:?set it to the node_modules folder that holds @earendil-works/pi-roam}"
node="${PI_ROAM_NODE:-node}"

[ -d "$repo/dist" ] || { echo "run npm run build first (roam/tools.ts imports dist/)" >&2; exit 1; }
"$node" "$repo/roam/scripts/version.mjs" --check

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
copy() { cp -cR "$@" 2>/dev/null || cp -R "$@"; }
(cd "$repo" && copy package.json dist roam node_modules "$work/")
# Pi Roam's test server expects the app's package outside the tested repository; a devDependency inside the repository
# would make its published contracts look like the plugin's own files.
if [ -e "$work/node_modules/@earendil-works/pi-roam" ]; then
	mv "$work/node_modules/@earendil-works/pi-roam" "$work/pi-roam-installed"
fi
ln -s "$PI_ROAM_MODULES/@earendil-works/pi-roam" "$work/node_modules/@earendil-works/pi-roam"
cd "$work"
"$node" --disable-warning=ExperimentalWarning --import @earendil-works/pi-roam/v1/testing/register \
	--test --test-timeout=120000 "roam/test/*.test.ts"
