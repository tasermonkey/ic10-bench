/**
 * An extension that names an instruction it never adds to the emulator's table, as one loaded
 * against a second copy of @tasermonkey/ic10 would look, for extensions.test.ts.
 */
import type { Ic10Extension } from "../../src/extensions.ts";

export const ic10Extension: Ic10Extension = { name: "lost mod", instructions: { tstlost: {} } };
