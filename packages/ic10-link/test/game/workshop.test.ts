import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { findWorkshop, listWorkshopScripts, parseInstructionXml } from "../../src/game/workshop.ts";
import { type Folder, instructionXml, makeFolder } from "../project.ts";

const folders: Folder[] = [];
afterEach(() => {
	for (const folder of folders.splice(0)) folder.remove();
});

function folder(files: Record<string, string | object>): Folder {
	const made = makeFolder(files);
	folders.push(made);
	return made;
}

describe("parseInstructionXml", () => {
	it("reads the title, author and code, decoding XML's escapes", () => {
		const xml = instructionXml("[F&amp;S] Solar", 'lbn r9 1 HASH(&quot;Trinity&quot;) Setting 1\r\nslt r0 r1 r2 # &lt; &#62; &#x41;');
		expect(parseInstructionXml("1698441282", xml)).toEqual({
			id: "1698441282",
			title: "[F&S] Solar",
			author: "Someone",
			code: 'lbn r9 1 HASH("Trinity") Setting 1\r\nslt r0 r1 r2 # < > A',
		});
	});

	it("takes a CDATA section as it is, an empty element as no code, and the id for a missing title", () => {
		expect(parseInstructionXml("7", "<InstructionData><Instructions><![CDATA[yield & j 0]]></Instructions></InstructionData>")).toEqual({
			id: "7",
			title: "7",
			code: "yield & j 0",
		});
		expect(parseInstructionXml("8", "<InstructionData><Title>T</Title><Instructions /></InstructionData>").code).toBe("");
		expect(parseInstructionXml("9", "<InstructionData><TitleX>no</TitleX></InstructionData>").title).toBe("9");
	});
});

describe("listWorkshopScripts", () => {
	it("lists the items with an instruction.xml, in id order, and skips mods", () => {
		const workshop = folder({
			"30/instruction.xml": instructionXml("Thirty", "yield"),
			"4/instruction.xml": instructionXml("Four", "j 0"),
			"5/About/About.xml": "<ModMetadata />",
			"5/Mod.dll": "",
		});
		expect(listWorkshopScripts(workshop.root).map((script) => [script.id, script.title])).toEqual([
			["4", "Four"],
			["30", "Thirty"],
		]);
	});
});

describe("findWorkshop", () => {
	const content = (...ids: string[]) => Object.fromEntries(ids.map((id) => [`steamapps/workshop/content/${id}/1/instruction.xml`, "<x />"]));

	it("finds Stationeers' folder in the first of Steam's libraries that has one, from libraryfolders.vdf", () => {
		const library = folder(content("544550"));
		const steam = folder({
			...content("108600"),
			"steamapps/libraryfolders.vdf": `"libraryfolders"\n{\n\t"0"\n\t{\n\t\t"path"\t\t"${library.root.replaceAll("\\", "\\\\")}"\n\t}\n}\n`,
		});
		expect(findWorkshop({ steam: () => steam.root })).toBe(join(library.root, "steamapps", "workshop", "content", "544550"));
	});

	it("takes Steam's own folder first, and --workshop over both", () => {
		const steam = folder(content("544550"));
		expect(findWorkshop({ steam: () => steam.root })).toBe(join(steam.root, "steamapps", "workshop", "content", "544550"));
		const given = folder({});
		expect(findWorkshop({ workshop: ".", cwd: given.root, steam: () => steam.root })).toBe(given.root);
	});

	it("says where it looked, when no library has one, or --workshop is no folder", () => {
		const steam = folder({});
		expect(() => findWorkshop({ steam: () => steam.root })).toThrow(`No Stationeers Workshop folder in Steam's libraries (${steam.root}).`);
		expect(() => findWorkshop({ workshop: "nowhere", cwd: steam.root })).toThrow(`${join(steam.root, "nowhere")}: no such folder`);
	});
});
