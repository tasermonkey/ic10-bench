/**
 * A stand-in for a mod's extension package (as @tasermonkey/ic10-bench-opext is), for
 * extensions.test.ts: `tstjmp target` jumps like `j`.
 */
import { ArgumentCalculators, Instruction, type InstructionArgument, instructions } from "@tasermonkey/ic10";
import type { Ic10Extension } from "../../src/extensions.ts";

class TstjmpInstruction extends Instruction {
	override argumentList(): InstructionArgument[] {
		return [ArgumentCalculators.jumpTarget()];
	}

	override run(): void {
		this.context.setNextLineIndex(this.getArgumentValue<number>(0));
	}
}

Object.assign(instructions, { tstjmp: TstjmpInstruction });

export const ic10Extension: Ic10Extension = {
	name: "test mod",
	instructions: { tstjmp: { jumpTarget: 0, writesFirst: false } },
};
