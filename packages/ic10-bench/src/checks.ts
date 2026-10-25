/**
 * Every script in a project checked, from one line in a test file:
 *
 * ```ts
 * import { describeScriptChecks } from "@tasermonkey/ic10-bench/checks";
 *
 * describeScriptChecks();
 * ```
 *
 * For each script under the `dir` in the project's `ic10-lint.json` (default `ic10/`), one test per
 * group of @tasermonkey/ic10-lint's rules, checked against the project's device catalogue (mods
 * included), and an `idle` test that runs the script for 50 ticks against stand-in devices. A rule
 * the config sets to "warn" passes, and its findings show as warnings on the test.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Housing } from "@tasermonkey/ic10";
import {
	type FileReport,
	type Finding,
	findScripts,
	lintFile,
	loadConfig,
	loadExtensions,
	normalizeSeverity,
	overrideFor,
	overrideMatches,
	parseLiteral,
	parseScript,
	perChipFile,
	projectRelative,
	readPerChipFile,
	type SeveritySetting,
} from "@tasermonkey/ic10-lint";
import { describe, expect, it, type TestContext } from "vitest";
import { loadCatalog } from "./catalog/catalog.ts";
import { acceptEveryLogicType, connectStubs } from "./engine/stub.ts";
import { projectRoot } from "./project.ts";
import type { DeviceKind, IdleStubs } from "./world/kinds.ts";
import { sim } from "./world/sim.ts";

const PINS = ["d0", "d1", "d2", "d3", "d4", "d5"] as const;

/** The tests made for each script, and the ic10-lint rules each one runs. */
export const CHECK_GROUPS: Record<string, readonly string[]> = {
	limits: ["max-lines", "max-columns", "max-bytes"],
	loads: ["validate"],
	devices: ["batch-ops", "hash-name"],
	style: ["relative-branch-to-label", "absolute-jump-number", "per-chip-block", "per-chip-jump", "unused", "register-flow"],
};

/** The idle run's length, and what it's for. */
export const IDLE_TICKS = 50;

/**
 * The halts that mean the script needs a device the idle run doesn't stand in for: one found by a
 * reference ID the script works out rather than writes.
 */
const NEEDS_DEVICE = /Device on pin \d+ not found|must be device id|device (?:is )?not (?:found|set)/i;

/** A whole number written in the script: decimal, `$hex` or `%binary`. */
const WHOLE_NUMBER = /^(?:\d+|\$[0-9A-Fa-f_]+|%[01_]+)$/;

/**
 * @internal Every positive whole number the script writes, as possible reference IDs: the idle run
 * puts a stand-in device at each, so `ld r0 $1488 On` finds one. `HASH("…")` and constants aren't
 * included.
 */
export function referenceIdLiterals(source: string): number[] {
	const ids = new Set<number>();
	for (const line of parseScript(source).lines) {
		for (const token of line.tokens.slice(1)) {
			if (!WHOLE_NUMBER.test(token)) continue;
			const value = parseLiteral(token);
			if (value !== undefined && Number.isSafeInteger(value) && value > 0) ids.add(value);
		}
	}
	return [...ids];
}

export interface ScriptChecksOptions {
	/** The project's folder. Default: the project `defineIc10Config` set, or the working directory. */
	root?: string;
	/** The config file, if not `ic10-lint.json` in the project's folder. */
	config?: string;
	/**
	 * Device kinds from extension packages. A script whose `<script>.json` names one's prefab as its
	 * `"host"` runs its idle check in that kind's device, as the kind's `idle()` sets it up.
	 */
	extensions?: readonly DeviceKind<unknown>[];
}

const where = (f: Finding) => `line ${f.line + 1}:${f.column + 1} ${f.rule}: ${f.message}${f.text ? `  (${f.text})` : ""}`;

/** What the checks use of Vitest's test context. */
export type CheckContext = Pick<TestContext, "annotate" | "skip">;

/** @internal A group's test: fail with the errors; show the warnings on the test. */
export async function checkFindings(context: CheckContext, findings: Finding[]): Promise<void> {
	for (const f of findings.filter((f) => f.severity === "warning")) await context.annotate(where(f), "warning");
	const errors = findings.filter((f) => f.severity === "error").map(where);
	expect(errors, errors.join("\n")).toEqual([]);
}

/**
 * @internal The idle test: build the script's housing with a stand-in device on every pin and at
 * every reference ID the script writes, let the housing answer any logic type (for a chip meant to
 * sit in another device), run it, and fail on a halt or an automatic yield. Everything reads 0, so
 * this runs the paths a script takes with its devices empty, off or at rest. A halt for a device it
 * still can't find skips the test instead. A script whose `<script>.json` names a `host` runs in
 * that device kind's device instead, with stand-ins on the pins the kind gives it.
 */
export async function checkIdle(
	context: CheckContext,
	root: string,
	file: string,
	severity: SeveritySetting,
	extensions: readonly DeviceKind<unknown>[] = [],
): Promise<void> {
	const ids = referenceIdLiterals(readFileSync(file, "utf8"));
	const perScript = perChipFile(file);
	const host = existsSync(perScript) ? readPerChipFile(perScript, projectRelative(root, perScript)).host : undefined;
	const kind = host === undefined ? undefined : extensions.find((k) => k.prefab === host);
	if (host !== undefined && !kind?.idle) {
		throw new Error(
			kind
				? `its host ${host} has no idle() in its extension, so it can't run alone`
				: `its host is ${host}: pass that extension's device kind to describeScriptChecks({ extensions })`,
		);
	}

	let world: Awaited<ReturnType<ReturnType<typeof sim>["build"]>>;
	let chipKey = "ic";
	try {
		const builder = sim({ root, debug: false });
		if (kind) {
			const pins = Object.fromEntries(PINS.map((pin) => [pin, `stub-${pin}`])) as IdleStubs["pins"];
			for (const key of Object.values(pins)) builder.stub(key);
			for (const id of ids) builder.stub(`stub-${id}`, { id });
			const idle = kind.idle!(file, { pins });
			chipKey = idle.chip;
			world = await builder.add("host", kind, idle.options).build();
		} else {
			world = await builder.housing("ic", { file }).build();
		}
	} catch (error) {
		context.skip(`doesn't load, so it can't run (see "loads"): ${(error as Error).message}`);
		return;
	}
	if (!kind) {
		const housing = world.db("ic").raw as Housing;
		connectStubs(housing, ids);
		acceptEveryLogicType(housing);
	}
	await world.runTicks(IDLE_TICKS);
	const chip = world.chip(chipKey);
	const halt = chip.halt;
	if (halt && NEEDS_DEVICE.test(halt.error.message)) {
		context.skip(`needs devices: ${halt.error.message} at line ${halt.line + 1}`);
		return;
	}
	const problems: string[] = [];
	if (halt) problems.push(`halted at line ${halt.line + 1} in tick ${halt.tick}: ${halt.error.message}`);
	if (chip.autoYields > 0) {
		const last = chip.autoYieldLog.at(-1)!;
		problems.push(
			`ran out of its ${chip.linesPerTick} lines ${chip.autoYields} times in ${IDLE_TICKS} ticks (last at line ${last.line + 1}): a loop with no yield or sleep`,
		);
	}
	if (normalizeSeverity(severity) === "warning") {
		for (const problem of problems) await context.annotate(`idle: ${problem}`, "warning");
		return;
	}
	expect(problems, problems.join("\n")).toEqual([]);
}

/** Describe the checks for every script in the project. Call it at the top level of a test file. */
export function describeScriptChecks(options: ScriptChecksOptions = {}): void {
	const root = resolve(options.root ?? projectRoot());
	const config = loadConfig(root, options.config);
	const catalog = loadCatalog(root);
	const scripts = existsSync(config.dir) ? findScripts(config.dir) : [];
	const idleSeverity = (file: string) => overrideFor(config, projectRelative(root, file))?.rules?.idle ?? config.rules.idle ?? "error";

	const reports = new Map<string, Promise<FileReport>>();
	const lintOnce = (file: string) => {
		let pending = reports.get(file);
		if (!pending) reports.set(file, (pending = lintFile(file, config, catalog)));
		return pending;
	};

	describe("scripts", () => {
		it(`finds scripts in ${projectRelative(root, config.dir) || "."}`, () => {
			expect(scripts.length, `no .ic10 files under ${config.dir}`).toBeGreaterThan(0);
		});

		it("has overrides only for scripts that exist", () => {
			const known = scripts.map((file) => projectRelative(root, file));
			expect(Object.keys(config.overrides).filter((key) => !known.some((path) => overrideMatches(key, path)))).toEqual([]);
		});

		for (const file of scripts) {
			describe(projectRelative(root, file), () => {
				for (const [group, rules] of Object.entries(CHECK_GROUPS)) {
					it(group, async (context) => {
						const { findings } = await lintOnce(file);
						await checkFindings(context, findings.filter((f) => rules.includes(f.rule)));
					});
				}
				const severity = idleSeverity(file);
				if (normalizeSeverity(severity) !== "off") {
					// The config's extensions first: a mod's instructions must be known before the script compiles.
					it("idle", async (context) => {
						await loadExtensions(config);
						await checkIdle(context, root, file, severity, options.extensions);
					});
				}
			});
		}
	});
}
