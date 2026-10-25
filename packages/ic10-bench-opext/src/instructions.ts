/**
 * tmsi, tmjc and tmjr, as the tmz-opext mod runs them (frame.ts has the call stack itself). Each
 * is one line, however much it copies. In the emulator's sandbox (ic10-lint's `validate`), where
 * registers read 0 and the stack is fresh on every read, they only check their operands.
 */
import {
	ArgumentCalculators,
	ArgumentIc10Error,
	ErrorSeverity,
	Instruction,
	type InstructionArgument,
	SandboxContext,
} from "@tasermonkey/ic10";
import { call, chipError, init, MAX_ARGS, MAX_DEST, ret, roundEven } from "./frame.ts";

/** Marks the classes this package added to the emulator's table, so a second import can tell them from another mod's. */
export const BRAND: unique symbol = Symbol.for("@tasermonkey/ic10-bench-opext");

/** One of the mod's instructions: it takes `min` to `max` operands. */
abstract class OpextInstruction extends Instruction {
	static readonly [BRAND] = true;

	protected abstract readonly name: string;
	protected abstract readonly min: number;
	protected abstract readonly max: number;

	/** The operand rules for the first `n` operands. */
	protected abstract operands(n: number): InstructionArgument[];

	override argumentList(): InstructionArgument[] {
		return this.operands(Math.min(Math.max(this.args.length, this.min), this.max));
	}

	// The game refuses the whole script for a wrong count when it compiles; here the line halts the
	// chip when it runs, and ic10-lint's validate reports it.
	override execute(): void | Promise<void> {
		if (this.args.length < this.min || this.args.length > this.max) {
			const takes = this.min === this.max ? `${this.min}` : `${this.min} to ${this.max}`;
			this.addError(
				new ArgumentIc10Error({
					message: `IncorrectArgumentCount: ${this.name} takes ${takes} operands, not ${this.args.length}`,
					code: "IncorrectArgumentCount",
					severity: ErrorSeverity.Strong,
				}),
			);
			return;
		}
		return super.execute();
	}

	protected get sandbox(): boolean {
		return this.context instanceof SandboxContext;
	}

	/**
	 * An operand as the game's whole-number operands read it: a register's value rounded, a written
	 * number that isn't whole an InvalidInteger.
	 */
	protected integer(i: number): number {
		const value = this.getArgumentValue<number>(i);
		if (Number.isInteger(value)) return value;
		if (Number.isFinite(Number(this.args[i]!.text))) {
			throw chipError("InvalidInteger", `${this.name} takes a whole number, not ${this.args[i]!.text}`);
		}
		return roundEven(value);
	}
}

/** `tmsi base count`: a call stack at stack address base, each call saving r0…r(count-1). */
export class TmsiInstruction extends OpextInstruction {
	protected readonly name = "tmsi";
	protected readonly min = 2;
	protected readonly max = 2;

	protected operands(): InstructionArgument[] {
		return [ArgumentCalculators.anyNumber("base"), ArgumentCalculators.anyNumber("count")];
	}

	override run(): void {
		const base = this.integer(0);
		const count = this.integer(1);
		if (!this.sandbox) init(this.context, base, count);
	}
}

/** `tmjc r? target [a [b [c [d [e]]]]]`: a call to target, with a–e in r0–r4; its value lands in r?. */
export class TmjcInstruction extends OpextInstruction {
	protected readonly name = "tmjc";
	protected readonly min = 2;
	protected readonly max = 2 + MAX_ARGS;

	protected operands(n: number): InstructionArgument[] {
		return [
			ArgumentCalculators.registerLink("dest"),
			ArgumentCalculators.jumpTarget("target"),
			...Array.from({ length: n - 2 }, () => ArgumentCalculators.anyNumber()),
		];
	}

	override run(): void {
		const dest = this.getArgumentValue<number>(0);
		const target = this.getArgumentValue<number>(1);
		// Every value is read before any register changes, so tmjc r0 f r1 r0 swaps them.
		const args = this.args.slice(2).map((_, i) => this.getArgumentValue<number>(i + 2));
		if (this.sandbox) {
			if (dest > MAX_DEST) throw chipError("OutOfRegisterBounds", `tmjc's result goes in r0 to r${MAX_DEST}, not r${dest}`);
		} else {
			call(this.context, dest, this.context.currentLinePosition + 1, args);
		}
		this.context.setNextLineIndex(target);
	}
}

/** `tmjr [value]`: back from the last tmjc, its registers restored and value in its r?. */
export class TmjrInstruction extends OpextInstruction {
	protected readonly name = "tmjr";
	protected readonly min = 0;
	protected readonly max = 1;

	protected operands(n: number): InstructionArgument[] {
		return n === 0 ? [] : [ArgumentCalculators.anyNumber("value")];
	}

	override run(): void {
		const value = this.args.length > 0 ? this.getArgumentValue<number>(0) : undefined;
		if (this.sandbox) return;
		this.context.setNextLineIndex(ret(this.context, value));
	}
}
