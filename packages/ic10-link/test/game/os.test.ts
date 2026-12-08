import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { documentsFolder, expandWindowsVariables, steamFolders } from "../../src/game/os.ts";

describe("documentsFolder", () => {
	it("is Windows' Documents folder when there is one, else the one in the home folder", () => {
		expect(documentsFolder({}, () => "D:\\OneDrive\\Documents")).toBe("D:\\OneDrive\\Documents");
		expect(documentsFolder({}, () => undefined)).toBe(join(homedir(), "Documents"));
	});
});

describe("steamFolders", () => {
	it("is Windows' Steam folder when there is one, else where Steam goes on Linux", () => {
		expect(steamFolders(() => "c:/program files (x86)/steam")).toEqual(["c:/program files (x86)/steam"]);
		expect(steamFolders(() => undefined)).toEqual([join(homedir(), ".steam", "steam"), join(homedir(), ".local", "share", "Steam")]);
	});
});

describe("expandWindowsVariables", () => {
	it("expands %NAME%, whatever its case, and leaves unknown ones", () => {
		const env = { USERPROFILE: "C:\\Users\\me" };
		expect(expandWindowsVariables("%UserProfile%\\Documents", env)).toBe("C:\\Users\\me\\Documents");
		expect(expandWindowsVariables("%NOPE%\\Documents", env)).toBe("%NOPE%\\Documents");
	});
});
