/**
 * The fixture project's scripts, checked as a project's own test file would. Its ic10-lint.json
 * names the extension in "extensions", which is all a project needs: lint, the checks and the
 * idle run then know the instructions.
 */
import { join } from "node:path";
import { describeScriptChecks } from "@tasermonkey/ic10-bench/checks";

describeScriptChecks({ root: join(import.meta.dirname, "fixtures", "project") });
