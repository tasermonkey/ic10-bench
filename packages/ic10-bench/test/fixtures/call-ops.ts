/**
 * A stand-in for a mod's call and return instructions (as tmz-opext's tmjc and tmjr are), for the
 * debugger's tests: `xcall target` keeps the line after it in r10 and jumps; `xret` jumps back to r10.
 */
import { ArgumentCalculators, Instruction, type InstructionArgument, instructions } from "@tasermonkey/ic10";
import { registerExtension } from "@tasermonkey/ic10-lint";

class XcallInstruction extends Instruction {
	override argumentList(): InstructionArgument[] {
		return [ArgumentCalculators.jumpTarget()];
	}

	override run(): void {
		this.context.setRegister(10, this.context.currentLinePosition + 1);
		this.context.setNextLineIndex(this.getArgumentValue<number>(0));
	}
}

class XretInstruction extends Instruction {
	override argumentList(): InstructionArgument[] {
		return [];
	}

	override run(): void {
		this.context.setNextLineIndex(this.context.getRegister(10));
	}
}

Object.assign(instructions, { xcall: XcallInstruction, xret: XretInstruction });
registerExtension({ name: "test calls", instructions: { xcall: { jumpTarget: 0, flow: "call" }, xret: { flow: "return" } } });
