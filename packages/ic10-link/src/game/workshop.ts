/**
 * The Steam Workshop's side: the scripts the player is subscribed to. Steam keeps each Workshop
 * item in `<library>/steamapps/workshop/content/544550/<item id>/`, 544550 being Stationeers. A
 * script's folder has an `instruction.xml`, the game's `InstructionData` (as its script library
 * saves it too): `<Title>`, `<Author>`, `<Instructions>` (the code), written by .NET's
 * XmlSerializer. A mod's folder has an `About/` folder instead, and no `instruction.xml`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { steamFolders } from "./os.ts";

/** Stationeers' app id on Steam: its Workshop items are in `steamapps/workshop/content/<this>`. */
export const STATIONEERS_APP_ID = "544550";

/** A Workshop script, as its `instruction.xml` has it. */
export interface WorkshopScript {
	/** The Workshop item's id: its folder's name, and the number in its Steam page's address. */
	id: string;
	/** Its title, or its id if it has none. */
	title: string;
	author?: string;
	/** The code, as the file has it. */
	code: string;
}

export interface FindWorkshopOptions {
	/** `--workshop`, relative to `cwd`. */
	workshop?: string;
	/** What relative paths are from. Default: the working folder. */
	cwd?: string;
	/** Where Steam is installed, as Windows has it, or undefined. For tests; default reads the registry (`os.ts`). */
	steam?: () => string | undefined;
}

/** `&quot;` → `"`, `&#60;` → `<`, and a CDATA section's text as it is. */
function decodeXml(text: string): string {
	const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
	return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (whole, cdata: string | undefined, entity: string | undefined) => {
		if (cdata !== undefined) return cdata;
		if (entity!.startsWith("#x") || entity!.startsWith("#X")) return String.fromCodePoint(parseInt(entity!.slice(2), 16));
		if (entity!.startsWith("#")) return String.fromCodePoint(parseInt(entity!.slice(1), 10));
		return named[entity!.toLowerCase()] ?? whole;
	});
}

/** The text of `instruction.xml`'s first `<name>` element, decoded; "" for `<name />`; undefined without one. */
function element(xml: string, name: string): string | undefined {
	const match = new RegExp(`<${name}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</${name}>)`).exec(xml);
	return match ? decodeXml(match[1] ?? "") : undefined;
}

/** A Workshop script from its `instruction.xml`'s text; `id` is its folder's name. */
export function parseInstructionXml(id: string, xml: string): WorkshopScript {
	const author = element(xml, "Author")?.trim();
	return {
		id,
		title: element(xml, "Title")?.trim() || id,
		...(author ? { author } : {}),
		code: element(xml, "Instructions") ?? "",
	};
}

/** The library folders `libraryfolders.vdf` lists (its `"path"` values), with Steam's own first. */
function libraries(steam: string): string[] {
	const vdf = join(steam, "steamapps", "libraryfolders.vdf");
	const listed = existsSync(vdf)
		? [...readFileSync(vdf, "utf8").matchAll(/"path"\s+"((?:[^"\\]|\\.)*)"/g)].map((match) => match[1]!.replace(/\\(.)/g, "$1"))
		: [];
	return [steam, ...listed];
}

/**
 * Stationeers' Workshop folder: `--workshop`, else `steamapps/workshop/content/544550` in the first
 * of Steam's libraries that has one. Throws when none does: Steam makes it on the first
 * subscription.
 */
export function findWorkshop(options: FindWorkshopOptions = {}): string {
	const cwd = options.cwd ?? process.cwd();
	if (options.workshop) {
		const dir = resolve(cwd, options.workshop);
		if (!existsSync(dir)) throw new Error(`${dir}: no such folder`);
		return dir;
	}
	const looked = steamFolders(options.steam).flatMap(libraries);
	const found = looked.map((library) => join(library, "steamapps", "workshop", "content", STATIONEERS_APP_ID)).find((dir) => existsSync(dir));
	if (found) return found;
	throw new Error(`No Stationeers Workshop folder in Steam's libraries (${looked.join(", ") || "none found"}). Subscribe to a script, or give --workshop.`);
}

/** The Workshop folder's scripts (its items with an `instruction.xml`), in id order. */
export function listWorkshopScripts(workshop: string): WorkshopScript[] {
	return readdirSync(workshop, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && existsSync(join(workshop, entry.name, "instruction.xml")))
		.map((entry) => parseInstructionXml(entry.name, readFileSync(join(workshop, entry.name, "instruction.xml"), "utf8")))
		.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}
