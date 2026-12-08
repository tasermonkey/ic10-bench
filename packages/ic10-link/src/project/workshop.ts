/**
 * `workshop`: the Workshop scripts the player is subscribed to, copied into the project as `.ic10`
 * files, so `auto-map` maps the chips named like them and passes send them, like any script. The
 * folder is a copy of Steam's, so it's rewritten each time, and a pass that copies a chip's edit
 * into it warns.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { loadConfig, projectRelative } from "@tasermonkey/ic10-lint";
import { listWorkshopScripts, type WorkshopScript } from "../game/workshop.ts";
import { gameText } from "../sync/text.ts";

/** The folder, in the project's folder of scripts, where `auto-map` and lint find them. */
export const WORKSHOP_DIR = "workshop-items";

/** The project's folder of Workshop copies: `WORKSHOP_DIR` in ic10-lint's `dir`, absolute. */
export function workshopDir(root: string): string {
	return join(loadConfig(root).dir, WORKSHOP_DIR);
}

/** Whether `file` (absolute) is in `dir`, the project's folder of Workshop copies (`workshopDir`). */
export function isWorkshopCopy(dir: string, file: string): boolean {
	const path = relative(dir, file);
	return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

/** What happened to a script's copy. */
export type ExtractChange = "new" | "updated" | "same";

export interface ExtractedScript extends WorkshopScript {
	/** Its copy's file name, in the folder. */
	file: string;
	change: ExtractChange;
	lines: number;
}

export interface ExtractResult {
	/** The folder, relative to the project, with forward slashes. */
	dir: string;
	scripts: ExtractedScript[];
	/** The folder's `.ic10` files that no Workshop script has now: unsubscribed, or retitled. Left as they are. */
	others: string[];
}

/** A title as a file name: Windows' reserved characters as `_`, without trailing dots or spaces. */
function fileName(title: string): string {
	return title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/, "");
}

/**
 * Copies each script in the Workshop folder `workshop` into the project's folder of Workshop copies
 * (`workshopDir`), as `<title>.ic10`, as the game keeps it (`gameText`). Two scripts with one
 * title: the later ids get ` [<id>]` after it. A copy that's already the same isn't written.
 */
export function extractWorkshop(root: string, workshop: string): ExtractResult {
	const out = workshopDir(root);
	mkdirSync(out, { recursive: true });
	const taken = new Set<string>();
	const scripts = listWorkshopScripts(workshop).map((script): ExtractedScript => {
		let name = fileName(script.title) || script.id;
		if (taken.has(name.toLowerCase())) name = `${name} [${script.id}]`;
		taken.add(name.toLowerCase());
		const file = `${name}.ic10`;
		const path = join(out, file);
		const code = gameText(script.code);
		const text = code === "" ? "" : `${code}\n`;
		const before = existsSync(path) ? readFileSync(path, "utf8") : undefined;
		if (before !== text) writeFileSync(path, text);
		const change = before === undefined ? "new" : before === text ? "same" : "updated";
		return { ...script, file, change, lines: code === "" ? 0 : code.split("\n").length };
	});
	const written = new Set(scripts.map((script) => script.file.toLowerCase()));
	const others = readdirSync(out, { withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.endsWith(".ic10") && !written.has(entry.name.toLowerCase()))
		.map((entry) => entry.name)
		.sort();
	return { dir: projectRelative(root, out), scripts, others };
}
