// Keeps roam/plugin.json's version equal to package.json's: `changeset version` bumps only package.json.
// Usage: node roam/scripts/version.mjs (copies the version) or node roam/scripts/version.mjs --check.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const manifestPath = join(root, "roam/plugin.json");

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

if (manifest.version !== pkg.version) {
	if (process.argv.includes("--check")) {
		console.error(`package.json ${pkg.version} and roam/plugin.json ${manifest.version} versions differ`);
		process.exit(1);
	}

	const text = readFileSync(manifestPath, "utf8");
	const from = `"version": "${manifest.version}"`;

	if (!text.includes(from)) {
		console.error(`roam/plugin.json: no ${from} to replace`);
		process.exit(1);
	}

	writeFileSync(manifestPath, text.replace(from, `"version": "${pkg.version}"`));
}
