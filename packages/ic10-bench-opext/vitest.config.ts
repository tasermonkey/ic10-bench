import { fileURLToPath } from "node:url";
// From source here; a project that installs the packages imports "@tasermonkey/ic10-bench/config".
import { defineIc10Config } from "../ic10-bench/src/config.ts";

export default defineIc10Config(
	{
		// Resolve @tasermonkey/ic10, ic10-lint and ic10-bench to their TypeScript sources (the "source"
		// export condition).
		resolve: { conditions: ["source"] },
		ssr: { resolve: { conditions: ["source"] } },
		test: {
			name: "ic10-bench-opext",
			include: ["test/**/*.test.ts"],
		},
	},
	// A project of its own: its ic10-lint.json names this package in "extensions", and its
	// ic10-mods/ has the DS-8 rack's catalogue entry.
	{ project: fileURLToPath(new URL("./test/fixtures/project", import.meta.url)) },
);
