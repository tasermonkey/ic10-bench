/** A project and a chipdata folder on disk, for the tests. */
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export interface Folder {
	root: string;
	remove(): void;
}

/** Files by path relative to the folder; objects are written as JSON. */
export function makeFolder(files: Record<string, string | object>): Folder {
	const root = mkdtempSync(join(tmpdir(), "ic10-link-"));
	for (const [path, content] of Object.entries(files)) {
		const full = join(root, path);
		mkdirSync(dirname(full), { recursive: true });
		writeFileSync(full, typeof content === "string" ? content : JSON.stringify(content, null, 2));
	}
	return { root, remove: () => rmSync(root, { recursive: true, force: true }) };
}

/** A Workshop script's `instruction.xml`, as the game writes it; `title` and `code` are as XML has them. */
export function instructionXml(title: string, code: string, author = "Someone"): string {
	return [
		'<?xml version="1.0" encoding="utf-8"?>',
		'<InstructionData xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
		"  <DateTime>134266315589659735</DateTime>",
		`  <Title>${title}</Title>`,
		"  <Description>Load it into the housing labeled &quot;Main&quot;</Description>",
		`  <Author>${author}</Author>`,
		code === "" ? "  <Instructions />" : `  <Instructions>${code}</Instructions>`,
		"</InstructionData>",
	].join("\r\n");
}

/** Sets a file's or folder's modified time, `secondsAgo` before now. */
export function touch(path: string, secondsAgo: number): void {
	const when = new Date(Date.now() - secondsAgo * 1000);
	utimesSync(path, when, when);
}
