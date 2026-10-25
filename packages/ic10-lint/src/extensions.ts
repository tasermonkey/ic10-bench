/**
 * Instructions a game mod adds, from the packages `ic10-lint.json` names in `"extensions"`
 * (`@tasermonkey/ic10-bench-opext`, say). Importing such a package adds its instructions to the
 * emulator's table, so `validate` and IC10 Bench's runs know them; its `ic10Extension` export says
 * how the rules should read them, since they can't tell from the name as they do for `j` or `b*`.
 */
import { createRequire } from "node:module";
import { isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isInstructionName } from "@tasermonkey/ic10";
import type { LintConfig } from "./config.ts";

/** How the rules read one of a mod's instructions. */
export interface InstructionShape {
	/** The argument (from 0) that's a jump target: a line, label or define, as `j` takes. */
	jumpTarget?: number;
	/** Whether the first argument is a register it writes, as for most instructions (default) rather than one it reads. */
	writesFirst?: boolean;
	/** A call or a return, for IC10 Bench's debugger's call stack (as `jal` and `j ra` are). */
	flow?: "call" | "return";
}

/** What an extension package exports as `ic10Extension`. */
export interface Ic10Extension {
	/** The mod, for messages. */
	name: string;
	instructions: Record<string, InstructionShape>;
}

const shapes = new Map<string, InstructionShape>();
const loaded = new Map<string, Promise<void>>();

/** The rules' view of a mod's instruction, or undefined for the game's own (and unknown ones). */
export function instructionShape(op: string): InstructionShape | undefined {
	return shapes.get(op);
}

/** Tell the rules about a mod's instructions; `loadExtensions` does this for each package it imports. */
export function registerExtension(extension: Ic10Extension): void {
	for (const [op, shape] of Object.entries(extension.instructions)) shapes.set(op, shape);
}

/**
 * Import the config's extensions, once each: a package name is found from the config's folder, as
 * the project would import it; a path (`./`, `../` or absolute) is from that folder too.
 */
export async function loadExtensions(config: Pick<LintConfig, "root" | "file" | "extensions">): Promise<void> {
	for (const spec of config.extensions ?? []) {
		const file = resolveExtension(config, spec);
		let loading = loaded.get(file);
		if (!loading) {
			loading = importExtension(file, spec);
			loaded.set(file, loading);
		}
		await loading;
	}
}

function resolveExtension(config: Pick<LintConfig, "root" | "file">, spec: string): string {
	if (isAbsolute(spec) || spec.startsWith("./") || spec.startsWith("../")) return resolve(config.root, spec);
	try {
		return createRequire(join(config.root, "package.json")).resolve(spec);
	} catch {
		throw new Error(`${config.file ?? config.root}: extension "${spec}" not found from ${config.root} (is it installed?)`);
	}
}

async function importExtension(file: string, spec: string): Promise<void> {
	const module = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as { ic10Extension?: Ic10Extension };
	const extension = module.ic10Extension;
	if (!extension) return;
	for (const op of Object.keys(extension.instructions)) {
		if (!isInstructionName(op)) {
			throw new Error(
				`extension "${spec}" (${extension.name}) didn't add ${op} to this copy of @tasermonkey/ic10: is a second copy installed?`,
			);
		}
	}
	registerExtension(extension);
}
