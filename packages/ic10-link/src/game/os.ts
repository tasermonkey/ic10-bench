/** What depends on the operating system: where the Documents folder is, and Steam's. */
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

/**
 * The Documents folder: Windows' own, from the registry (`windowsDocuments`), else
 * `<home>/Documents`. `windows` stands in for the registry in tests.
 */
export function documentsFolder(env: NodeJS.ProcessEnv = process.env, windows: () => string | undefined = () => windowsDocuments(env)): string {
	return windows() ?? join(homedir(), "Documents");
}

/**
 * Windows' Documents folder, from the registry; undefined on other systems. It can be moved
 * (OneDrive moves it to `<OneDrive>\Documents`), so `%USERPROFILE%\Documents` isn't always it.
 */
export function windowsDocuments(env: NodeJS.ProcessEnv = process.env): string | undefined {
	const value = registryValue("HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "Personal");
	return value ? expandWindowsVariables(value, env) : undefined;
}

/**
 * The folders Steam may be installed in: Windows' one, from the registry (`windowsSteam`), else
 * where Steam goes on Linux. `windows` stands in for the registry in tests.
 */
export function steamFolders(windows: () => string | undefined = windowsSteam): string[] {
	const installed = windows();
	if (installed) return [installed];
	return [join(homedir(), ".steam", "steam"), join(homedir(), ".local", "share", "Steam")];
}

/** Where Steam is installed, from the registry; undefined on other systems, or without Steam. */
export function windowsSteam(): string | undefined {
	return registryValue("HKCU\\Software\\Valve\\Steam", "SteamPath");
}

/** A value from Windows' registry, as text; undefined on other systems, or when it isn't there. */
function registryValue(key: string, name: string): string | undefined {
	if (process.platform !== "win32") return undefined;
	try {
		const output = execFileSync("reg", ["query", key, "/v", name], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
		return new RegExp(`${name}\\s+REG_\\w+\\s+(.+)`).exec(output)?.[1]?.trim() || undefined;
	} catch {
		return undefined;
	}
}

/** `%USERPROFILE%\Documents` → `C:\Users\me\Documents`; unknown variables are left as they are. */
export function expandWindowsVariables(text: string, env: NodeJS.ProcessEnv): string {
	return text.replace(/%([^%]+)%/g, (whole, name: string) => {
		const key = Object.keys(env).find((k) => k.toLowerCase() === name.toLowerCase());
		return key ? env[key]! : whole;
	});
}
