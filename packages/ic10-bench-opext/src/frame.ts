/**
 * The call stack the tmz-opext mod keeps in a chip's stack memory: its layout, checks and errors,
 * as the mod's CallStack.cs has them (the mod's REFERENCE.md). Every check comes before any write,
 * so an instruction that halts the chip changes nothing.
 */
import { type Context, ErrorSeverity, Ic10Error } from "@tasermonkey/ic10";

export const SP = 16;
export const RA = 17;
export const MIN_BASE = 2;
export const MAX_SAVED = 16;
export const MAX_ARGS = 5;
export const MAX_DEST = 15;
/** A chip's stack, as the game has it (`ProgrammableChip._Stack`), in a housing and in a DS-8 socket. */
export const STACK_SIZE = 512;

/** The game's error types the mod raises (`ProgrammableChipException.ICExceptionType`). */
export type GameError =
	| "IncorrectArgumentCount"
	| "InvalidInteger"
	| "StackOverFlow"
	| "StackUnderFlow"
	| "OutOfRegisterBounds"
	| "IndexOutOfRange";

/** An error the chip halts on, with the game's name as its code and at the start of its message. */
export function chipError(code: GameError, detail: string): Ic10Error {
	return new Ic10Error({ message: `${code}: ${detail}`, code, severity: ErrorSeverity.Strong });
}

/** C#'s `Math.Round`: halves go to the even neighbour. */
export function roundEven(value: number): number {
	const floor = Math.floor(value);
	const diff = value - floor;
	if (diff !== 0.5) return Math.round(value);
	return floor % 2 === 0 ? floor : floor + 1;
}

/** A register as a stack index, rounded as push and pop round `sp`; NaN or out of range is far below the stack. */
const index = (value: number) => (value >= -1e6 && value <= 1e6 ? roundEven(value) : -1_000_000);

const whole = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;

/** tmsi: the header at `base` (registers saved per call) and `base-1` (`base` itself, a marker), `ra` below it. */
export function init(context: Context, base: number, count: number): void {
	const stack = context.stack();
	if (base < MIN_BASE) throw chipError("StackUnderFlow", `tmsi's base ${base} is below ${MIN_BASE}`);
	if (base >= STACK_SIZE) throw chipError("StackOverFlow", `tmsi's base ${base} is past the stack's last address, ${STACK_SIZE - 1}`);
	if (count < 0 || count > MAX_SAVED) throw chipError("OutOfRegisterBounds", `tmsi saves 0 to ${MAX_SAVED} registers, not ${count}`);
	const sp = index(context.getRegister(SP));
	if (base - 1 < sp) throw chipError("StackOverFlow", `tmsi's header at ${base - 1}-${base} would reach sp (${sp})`);
	stack.set(base, count);
	stack.set(base - 1, base);
	context.setRegister(RA, base - 2);
}

interface Header {
	top: number;
	base: number;
	count: number;
}

/**
 * The header a frame at `ra` links to: `ra` must point just below a header or a frame, whose
 * address holds the base. tmsi not run, `ra` changed (`jal`, `move`) or the stack overwritten all end here.
 */
function header(context: Context): Header {
	const stack = context.stack();
	const top = index(context.getRegister(RA));
	const link = top + 1;
	const missing = () => chipError("IndexOutOfRange", `no call stack at ra (${context.getRegister(RA)}): run tmsi first, and don't change ra`);
	if (link < 0 || link >= STACK_SIZE - 1) throw missing();
	const base = stack.get(link);
	if (!whole(base, MIN_BASE, STACK_SIZE - 1) || link > base - 1 || stack.get(base - 1) !== base) throw missing();
	const count = stack.get(base);
	if (!whole(count, 0, MAX_SAVED)) throw missing();
	return { top, base, count };
}

/** tmjc: saves the return line, `dest` and r0… in a frame below `ra`, then puts `args` in r0…. */
export function call(context: Context, dest: number, returnLine: number, args: readonly number[]): void {
	if (dest < 0 || dest > MAX_DEST) throw chipError("OutOfRegisterBounds", `tmjc's result goes in r0 to r${MAX_DEST}, not r${dest}`);
	const { top, base, count } = header(context);
	const lowest = top - 2 - count;
	const sp = index(context.getRegister(SP));
	if (lowest < 0 || lowest < sp) throw chipError("StackOverFlow", `the call's frame would reach ${lowest < 0 ? "below address 0" : `sp (${sp})`}`);
	const stack = context.stack();
	const saved = Array.from({ length: count }, (_, i) => context.getRegister(i));
	stack.set(top, returnLine);
	stack.set(top - 1, dest);
	saved.forEach((value, i) => stack.set(top - 2 - i, value));
	stack.set(lowest, base);
	context.setRegister(RA, lowest - 1);
	args.forEach((value, i) => context.setRegister(i, value));
}

/** tmjr: restores the newest frame's registers and `ra`, then `value` (if any) into its dest. Returns the line to go back to. */
export function ret(context: Context, value: number | undefined): number {
	const { top, base, count } = header(context);
	if (top + 1 === base - 1) throw chipError("StackUnderFlow", "tmjr with no call open");
	const stack = context.stack();
	const frame = top + 3 + count;
	const damaged = () => chipError("IndexOutOfRange", `the call stack's frame at ${frame} is damaged`);
	if (frame > base - 2 || (base - 2 - frame) % (count + 3) !== 0) throw damaged();
	const returnLine = stack.get(frame);
	const dest = stack.get(frame - 1);
	if (!whole(returnLine, 0, Number.MAX_SAFE_INTEGER) || !whole(dest, 0, MAX_DEST)) throw damaged();
	for (let i = 0; i < count; i++) context.setRegister(i, stack.get(frame - 2 - i));
	context.setRegister(RA, frame);
	if (value !== undefined) context.setRegister(dest, value);
	return returnLine;
}
