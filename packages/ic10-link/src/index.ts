export { type CliIo, runCli } from "./cli.ts";

// The game's side: the IC10Sync mod's folder.
export {
	CHIPDATA_ENV,
	CHIPDATA_IN_DOCUMENTS,
	type Chip,
	type FindOptions,
	findChipdata,
	findStation,
	listChips,
	listStations,
	parseChipFile,
	type Station,
} from "./game/chipdata.ts";
export { documentsFolder, expandWindowsVariables, steamFolders, windowsDocuments, windowsSteam } from "./game/os.ts";
export {
	type FindWorkshopOptions,
	findWorkshop,
	listWorkshopScripts,
	parseInstructionXml,
	STATIONEERS_APP_ID,
	type WorkshopScript,
} from "./game/workshop.ts";

// The project's side: its station maps.
export {
	type AutoMapAmbiguous,
	type AutoMapped,
	type AutoMapResult,
	adoptChip,
	autoMap,
	chipId,
	type MapResult,
	mapChip,
	unmapChip,
} from "./project/mapping.ts";
export {
	type ChipEntry,
	checkStations,
	loadStation,
	type MissingScript,
	STATIONS_DIR,
	type StationMap,
	saveStation,
	scriptPath,
	stationFile,
} from "./project/stations.ts";
export {
	type ExtractChange,
	type ExtractedScript,
	type ExtractResult,
	extractWorkshop,
	isWorkshopCopy,
	WORKSHOP_DIR,
	workshopDir,
} from "./project/workshop.ts";

// Comparing and copying between the two.
export {
	addPerChipBlock,
	addPerChipNames,
	blockLines,
	checkPerChipFiles,
	defineValues,
	hasPerChip,
	maskDefines,
	maskPerChip,
	type PerChip,
	type PerChipValues,
	perChipOf,
	perChipValues,
	withDefines,
	withPerChip,
} from "./sync/per-chip.ts";
export { checkScript, type GateOptions, type GateResult, overLimits, projectTests, projectVitest, type TestRun } from "./sync/gate.ts";
export { loadState, saveState, STATE_DIR, type SyncState, stateFile, textHash } from "./sync/state.ts";
export {
	type ChipFile,
	type Duplicate,
	type MappedChip,
	type MappedState,
	type PerChipBlockLines,
	type PerChipValue,
	type StationStatus,
	stationStatus,
	type UnmappedChip,
} from "./sync/status.ts";
export { newSession, type Outcome, type OutcomeKind, PRESERVED_DIR, type Session, type SyncOptions, syncOnce } from "./sync/sync.ts";
export { gameText } from "./sync/text.ts";

// The REPL.
export type { Terminal } from "./io.ts";
export { type ReplOptions, repl } from "./repl/repl.ts";
export { splitWords } from "./repl/words.ts";

// Watching for changes.
export { SETTLE_MS, Scheduler } from "./watch/scheduler.ts";
export { type ProjectChange, type WatchOptions, watch, watchProject, watchStation } from "./watch/watch.ts";
