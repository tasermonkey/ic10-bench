/**
 * tmsi, tmjc and tmjr in IC10 Bench, against the mod's REFERENCE.md: what a call saves, passes and
 * returns, and each of its errors.
 */
import { sim, type World } from "@tasermonkey/ic10-bench";
import { serverRack } from "@tasermonkey/ic10-bench-ds8";
import { describe, expect, it } from "vitest";
import "../src/index.ts";

/** A housing running `code`, after `ticks` ticks. */
async function run(code: string, ticks = 2): Promise<World> {
	const world = await sim({ debug: false }).housing("ic", { code }).build();
	await world.runTicks(ticks);
	return world;
}

const lines = (...code: string[]) => code.join("\n");

// The mod's example: fooCalc(a, b, c, d) = (b + c) * d, called with r1 r15 r14 r13 (43, 80, 8, 2).
const EXAMPLE = lines(
	"tmsi 511 16",
	"move r0 42",
	"move r1 43",
	"move r2 44",
	"move r3 45",
	"move r15 80",
	"move r14 8",
	"move r13 2",
	"tmjc r0 fooCalc r1 r15 r14 r13",
	"s db Setting r0",
	"end:",
	"yield",
	"j end",
	"fooCalc:",
	"add r15 r1 r2",
	"mul r15 r15 r3",
	"move r2 999",
	"move r3 998",
	"tmjr r15",
);

describe("a call", () => {
	it("passes values in r0-r4, returns one into tmjc's register, and restores the rest", async () => {
		const world = await run(EXAMPLE);
		const ic = world.chip("ic");
		expect(world.device("ic")).toHaveProps({ Setting: 176 });
		for (const [reg, value] of [["r0", 176], ["r1", 43], ["r2", 44], ["r3", 45], ["r13", 2], ["r14", 8], ["r15", 80], ["ra", 509]] as const) {
			expect(ic).toHaveRegister(reg, value);
		}
		expect(ic).toHaveNoErrors();
	});

	it("lays its frame out below ra: return line, dest, r0…r15, base", async () => {
		const ic = (await run(EXAMPLE)).chip("ic");
		const at = (address: number) => ic.stackAt(address);
		expect([at(511), at(510)]).toEqual([16, 511]);
		expect([at(509), at(508), at(507), at(506), at(494), at(493), at(492), at(491)]).toEqual([9, 0, 42, 43, 2, 8, 80, 511]);
	});

	it("nests, and recurses", async () => {
		const world = await run(
			lines(
				"tmsi 511 2",
				"move r0 5",
				"tmjc r1 fact r0",
				"s db Setting r1",
				"end:",
				"yield",
				"j end",
				"fact:",
				"ble r0 1 one",
				"sub r1 r0 1",
				"tmjc r1 fact r1",
				"mul r1 r1 r0",
				"tmjr r1",
				"one:",
				"tmjr 1",
			),
		);
		expect(world.device("ic")).toHaveProps({ Setting: 120 });
		expect(world.chip("ic")).toHaveRegister("r0", 5);
		expect(world.chip("ic")).toHaveRegister("ra", 509);
	});

	it("reads every value before writing any, so it can swap them", async () => {
		const world = await run(
			lines("tmsi 511 2", "move r0 1", "move r1 2", "tmjc r2 swap r1 r0", "s db Setting r2", "end:", "yield", "j end", "swap:", "mul r2 r0 10", "add r2 r2 r1", "tmjr r2"),
		);
		expect(world.device("ic")).toHaveProps({ Setting: 21 });
		expect(world.chip("ic")).toHaveRegister("r0", 1);
		expect(world.chip("ic")).toHaveRegister("r1", 2);
	});

	it("writes the value after the restore, so it lands even in a saved register", async () => {
		const ic = (await run(lines("tmsi 511 4", "move r3 5", "tmjc r3 f", "end:", "yield", "j end", "f:", "move r3 6", "tmjr 7"))).chip("ic");
		expect(ic).toHaveRegister("r3", 7);
	});

	it("leaves the register as restored when tmjr has no value, and doesn't restore what count leaves out", async () => {
		const world = await run(lines("tmsi 511 0", "move r0 5", "move r1 9", "tmjc r1 f", "s db Setting r0", "end:", "yield", "j end", "f:", "move r0 7", "tmjr"));
		expect(world.device("ic")).toHaveProps({ Setting: 7 });
		expect(world.chip("ic")).toHaveRegister("r1", 9);
		expect(world.chip("ic")).toHaveRegister("ra", 509);
	});

	it("runs in a DS-8 rack's socket", async () => {
		const world = await sim({ debug: false })
			.add("rack", serverRack, { chips: [{ key: "a", code: EXAMPLE.replace("s db Setting r0\n", "") }] })
			.build();
		await world.runTicks(2);
		expect(world.chip("a")).toHaveRegister("r0", 176);
		expect(world.chip("a")).toHaveRegister("r17", 509);
		expect(world.chip("a")).toHaveNoErrors();
	});
});

describe("errors", () => {
	const halts = async (code: string, line: number, error: string) => {
		const ic = (await run(code)).chip("ic");
		expect(ic).toHaveHalted({ line, code: error });
		return ic;
	};

	it("tmsi: base outside 2-511, count outside 0-16, or a header reaching sp", async () => {
		await halts("tmsi 512 4", 0, "StackOverFlow");
		await halts("tmsi 1 4", 0, "StackUnderFlow");
		await halts("tmsi 511 17", 0, "OutOfRegisterBounds");
		await halts("move sp 30\ntmsi 20 4", 1, "StackOverFlow");
		await halts("tmsi 1.5 4", 0, "InvalidInteger");
	});

	it("tmjc: no call stack at ra, a frame that would reach sp, or a register past r15", async () => {
		await halts("tmjc r0 0", 0, "IndexOutOfRange");
		await halts("tmsi 511 4\nmove ra 100\ntmjc r0 0", 2, "IndexOutOfRange");
		const ic = await halts("move sp 15\ntmsi 20 4\nmove r0 3\ntmjc r0 0 9", 3, "StackOverFlow");
		expect(ic).toHaveRegister("ra", 18);
		expect(ic).toHaveRegister("r0", 3);
		await halts("tmsi 511 4\ntmjc ra 0", 1, "OutOfRegisterBounds");
	});

	it("tmjr: no call open, or jal having moved ra", async () => {
		await halts("tmsi 511 4\ntmjr", 1, "StackUnderFlow");
		await halts("tmsi 511 4\njal 2\ntmjr", 2, "IndexOutOfRange");
	});

	it("the wrong number of operands", async () => {
		await halts("tmsi 511", 0, "IncorrectArgumentCount");
		await halts("tmjc r0", 0, "IncorrectArgumentCount");
		await halts("tmsi 511 4\ntmjc r0 0 1 2 3 4 5 6", 1, "IncorrectArgumentCount");
		await halts("tmjr 1 2", 0, "IncorrectArgumentCount");
	});
});
