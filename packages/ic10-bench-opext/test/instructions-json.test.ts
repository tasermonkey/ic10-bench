/**
 * ic10-instructions.json, the description editors read (the IC10 extension for VS Code), agrees with
 * the instructions here: the same names, operand counts, written register, jump target and flow.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Finding, lint, loadExtensions } from "@tasermonkey/ic10-lint";
import { beforeAll, describe, expect, it } from "vitest";
import { ic10Extension } from "../src/index.ts";

interface Operand {
	name: string;
	type: string;
	role?: "read" | "write" | "jump";
	optional?: boolean;
	into?: string;
}
interface Described {
	description: string;
	operands: Operand[];
	flow?: string;
}

const file = JSON.parse(readFileSync(join(import.meta.dirname, "../ic10-instructions.json"), "utf8")) as {
	name: string;
	instructions: Record<string, Described>;
};
const described = Object.entries(file.instructions);

beforeAll(() => loadExtensions({ root: import.meta.dirname, extensions: ["../src/index.ts"] }));

/** A line with the first `count` operands, each a value its type takes; jumps go to `start`. */
function line(name: string, operands: Operand[], count: number): string {
	const values = operands.slice(0, count).map((o) => (o.role === "jump" ? "start" : o.type.startsWith("r?") ? "r0" : "1"));
	return `start:\n${[name, ...values].join(" ")}`;
}

const operandErrors = (findings: Finding[]) =>
	findings.filter((f) => f.rule === "validate" && f.message.startsWith("IncorrectArgumentCount"));

describe("ic10-instructions.json", () => {
	it("names the mod and the same instructions as ic10Extension", () => {
		expect(file.name).toBe(ic10Extension.name);
		expect(Object.keys(file.instructions).sort()).toEqual(Object.keys(ic10Extension.instructions).sort());
	});

	it.each(described)("%s: its jump target, written register and flow are ic10Extension's", (name, op) => {
		const shape = ic10Extension.instructions[name as keyof typeof ic10Extension.instructions] as {
			jumpTarget?: number;
			writesFirst?: boolean;
			flow?: string;
		};
		const jump = op.operands.findIndex((o) => o.role === "jump");
		expect(jump === -1 ? undefined : jump).toBe(shape.jumpTarget);
		expect(op.operands[0]?.role === "write").toBe(shape.writesFirst ?? true);
		expect(op.flow).toBe(shape.flow);
	});

	it.each(described)("%s: takes the operand counts the file says, and no others", async (name, op) => {
		const min = op.operands.filter((o) => !o.optional).length;
		const max = op.operands.length;
		expect(op.operands.slice(min).every((o) => o.optional)).toBe(true);
		for (let count = min; count <= max; count++) expect(operandErrors(await lint(line(name, op.operands, count)))).toEqual([]);
		expect(operandErrors(await lint(`${line(name, op.operands, max)} 1`))).toHaveLength(1);
		if (min > 0) expect(operandErrors(await lint(line(name, op.operands, min - 1)))).toHaveLength(1);
	});
});
