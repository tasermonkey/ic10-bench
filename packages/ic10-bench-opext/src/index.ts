/**
 * The tmz-opext mod's call instructions (tmsi, tmjc, tmjr) for IC10 Bench. Importing this adds
 * them to the emulator; naming it in `ic10-lint.json`'s `"extensions"` does that for lint, the
 * script checks and ic10-link too.
 */
import { instructions } from "@tasermonkey/ic10";
import type { Ic10Extension } from "@tasermonkey/ic10-lint";
import { BRAND, TmjcInstruction, TmjrInstruction, TmsiInstruction } from "./instructions.ts";

export { chipError, type GameError, MAX_ARGS, MAX_DEST, MAX_SAVED, MIN_BASE, RA, SP } from "./frame.ts";
export { TmjcInstruction, TmjrInstruction, TmsiInstruction } from "./instructions.ts";

export const OPEXT_INSTRUCTIONS = { tmsi: TmsiInstruction, tmjc: TmjcInstruction, tmjr: TmjrInstruction };

/**
 * Add the instructions to the emulator's table (done on import). One of the same name from
 * somewhere else is an error: two mods can't both have it.
 */
export function registerOpext(): void {
	const table = instructions as Record<string, unknown>;
	for (const [name, instruction] of Object.entries(OPEXT_INSTRUCTIONS)) {
		const existing = table[name] as { [BRAND]?: boolean } | undefined;
		if (existing && !existing[BRAND]) throw new Error(`@tasermonkey/ic10-bench-opext: the emulator already has a ${name} instruction`);
		table[name] = instruction;
	}
}

registerOpext();

/** How ic10-lint's rules and IC10 Bench's debugger read the instructions. */
export const ic10Extension = {
	name: "tmz-opext",
	instructions: {
		tmsi: { writesFirst: false },
		tmjc: { jumpTarget: 1, writesFirst: true, flow: "call" },
		tmjr: { writesFirst: false, flow: "return" },
	},
} satisfies Ic10Extension;
