import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";
import { instructionShape, loadExtensions } from "../src/extensions.ts";
import { lintFile } from "../src/files.ts";
import { findings } from "./helpers.ts";
import { makeProject } from "./project.ts";

const FIXTURES = join(import.meta.dirname, "fixtures");

// The test mod's instruction is in the emulator's table from its import on, for this file's tests.
describe("extensions", () => {
	it("a mod's instruction is unknown until its extension is loaded, then lints like the game's", async () => {
		expect(await findings("validate", "tstjmp 0")).toEqual([[0, "error", expect.stringMatching(/tstjmp/)]]);
		expect(instructionShape("tstjmp")).toBeUndefined();

		await loadExtensions({ root: FIXTURES, extensions: ["./extension.ts"] });
		expect(await findings("validate", "start:\ntstjmp start")).toEqual([]);
		expect(instructionShape("tstjmp")).toEqual({ jumpTarget: 0, writesFirst: false });
	});

	it("reads the jump target the extension names, for absolute-jump-number", async () => {
		await loadExtensions({ root: FIXTURES, extensions: ["./extension.ts"] });
		const all = await findings("absolute-jump-number", "move r0 1\ntstjmp 3\nstart:\ntstjmp start");
		expect(all).toEqual([[1, "warning", "tstjmp to line 3 by number: it moves when lines are added above it; jump to a label instead"]]);
	});

	it("says which extension can't be found, and which didn't add its instructions", async () => {
		await expect(loadExtensions({ root: FIXTURES, file: "ic10-lint.json", extensions: ["@nobody/no-such-mod"] })).rejects.toThrow(
			/extension "@nobody\/no-such-mod" not found from .*\(is it installed\?\)/,
		);
		await expect(loadExtensions({ root: FIXTURES, extensions: ["./unregistered-extension.ts"] })).rejects.toThrow(
			/didn't add tstlost to this copy of @tasermonkey\/ic10: is a second copy installed\?/,
		);
	});

	it("lintFile loads the project's extensions first", async () => {
		const project = makeProject({
			"ic10/mod.ic10": "start:\nyield\ntstjmp start",
			"ic10-lint.json": { extensions: [join(FIXTURES, "extension.ts")] },
		});
		try {
			const config = loadConfig(project.root);
			const report = await lintFile(join(project.root, "ic10/mod.ic10"), config);
			expect(report.findings.filter((f) => f.severity === "error")).toEqual([]);
		} finally {
			project.remove();
		}
	});
});
