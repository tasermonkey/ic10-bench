# @tasermonkey/ic10-bench-opext

The tmz-opext mod's call instructions for [IC10 Bench](../ic10-bench#readme) and
[ic10-lint](../ic10-lint#readme): test and lint Stationeers IC10 scripts that use them.

| Instruction | Does |
| --- | --- |
| `tmsi base count` | Starts a call stack at stack address `base`, growing down; each call saves r0…r(count-1). |
| `tmjc r? target a b c d e` | Calls `target` with up to five values in r0–r4; the return value lands in `r?`. |
| `tmjr value` | Returns from the last call, restoring what it saved. |

The mod's REFERENCE.md (in its repo, `stationeers.tmz-opext`) has the stack layout, steps and
errors; this package follows it, and its errors carry the game's names as their codes
(`expect(chip).toHaveHalted({ code: "StackUnderFlow" })`).

## Getting started

1. In an IC10 Bench project, `npm install --save-dev @tasermonkey/ic10-bench-opext`.
2. Name it in `ic10-lint.json`:
   ```json
   { "extensions": ["@tasermonkey/ic10-bench-opext"] }
   ```
   Lint, IC10 Bench's tests and script checks, and ic10-link then know the instructions.

A test can also just `import "@tasermonkey/ic10-bench-opext"`.

`ic10-instructions.json` (named by `"ic10Instructions"` in package.json) describes the instructions
for editors: the IC10 extension for VS Code reads it through the same `ic10-lint.json` entry. It's
the mod's own file, copied; a test checks it against the instructions here.

## Differences from the game

- A wrong number of operands halts the chip when the line runs; the game refuses the whole script
  when it compiles. Lint reports it either way.
