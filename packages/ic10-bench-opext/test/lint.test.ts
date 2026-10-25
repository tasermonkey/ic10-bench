/**
 * ic10-lint with the extension loaded: scripts using the instructions pass, tmjc's target is read
 * as a jump, and what the mod refuses is an error.
 */
import { type Finding, lint, loadExtensions } from "@tasermonkey/ic10-lint";
import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => loadExtensions({ root: import.meta.dirname, extensions: ["../src/index.ts"] }));

const show = (findings: Finding[], rule: string) => findings.filter((f) => f.rule === rule).map((f) => [f.line, f.message]);

describe("lint", () => {
	it("passes a script that calls, returns and recurses", async () => {
		const findings = await lint("tmsi 511 2\nmove r0 5\ntmjc r1 fact r0\nyield\nfact:\nsub r1 r0 1\ntmjc r1 fact r1\ntmjr r1");
		expect(findings.filter((f) => f.severity === "error")).toEqual([]);
		expect(show(findings, "unused")).toEqual([]);
	});

	it("warns about tmjc to a line number, as for j", async () => {
		expect(show(await lint("tmsi 511 2\nyield\ntmjc r0 1"), "absolute-jump-number")).toEqual([
			[2, "tmjc to line 1 by number: it moves when lines are added above it; jump to a label instead"],
		]);
	});

	it("reports what the mod refuses: the operand count, a fraction, a register past r15", async () => {
		expect(show(await lint("tmsi 511"), "validate")).toEqual([[0, expect.stringMatching(/^IncorrectArgumentCount/)]]);
		expect(show(await lint("tmsi 1.5 4"), "validate")).toEqual([[0, expect.stringMatching(/^InvalidInteger/)]]);
		expect(show(await lint("start:\ntmjc r16 start"), "validate")).toEqual([[1, expect.stringMatching(/^OutOfRegisterBounds/)]]);
	});
});
