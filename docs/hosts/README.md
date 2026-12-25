# Host adapters

Arc is the electrical-engineering lab your coding assistant loads: a local
command line, a local MCP connection, and course-method files.

Cursor, Claude Code, Codex, and **ChatGPT desktop** are supported assistants.
They are not the only way to run it. `electrical-engineer` plus the local
window is a complete path with no assistant. Why Arc is not a generic command
line or MCP, and why the numbers stay deterministic:
[`ON_THE_HARNESS.md`](../ON_THE_HARNESS.md).

The quickest way to connect is one command, run for your homework folder:

```text
electrical-engineer hosts install --into <homework> --host all
```

It writes the MCP connection, the skills and the pack specialists for Cursor,
Claude Code and Codex. It keeps the settings you already have and backs them up.
`electrical-engineer hosts uninstall --into <homework>` removes only what it
added. `electrical-engineer hosts doctor` lists the engines Arc can find.

To connect by hand, point the assistant at this stdio command:

```text
electrical-engineer mcp
```

The Agents page in Arc shows the same steps for each assistant. There is no
desktop installer for Arc yet: install it from a clone first
([quick start](../../README.md#quick-start)).

**Same lab on every assistant:** same tools, same gates, unverified numbers
labeled. Same lab does not mean identical IDE screens.

**Tools the assistant can call:** list lab recipes, look up a citation, open
the local window, run a short simulation, propose a combination of allowed
checks, read the labeled result, look up a reference table, and work in the
same studio sessions that you see. Replay a named recipe is the command-line /
test path. This checkout has 81 named lab recipes. If none fits, the assistant
proposes allowed checks and Arc validates then runs. Photo / compose /
control-diagram never wait in chat: you get a
link to the local window. On a large assignment the assistant writes
`./runs/<id>/plan.md` first, then the explanation. Load at most two packs for
the homework, not every pack. Do not copy EE packs into this repo’s
`.cursor/skills/`.

**Not supported as v1 assistants:** ChatGPT in the browser or on a phone,
Claude Desktop, GitHub Copilot, Gemini CLI.

**Pack helpers:** `electrical-engineer hosts install --into <homework>`
(or copy [`../../hosts/adapters/`](../../hosts/adapters/README.md)
into *your* homework project). At most two packs. They share the saved run
folder. Arc does not start those helpers.

**MATLAB / Simulink:** do **not** add MathWorks MCP or Simulink Agentic Toolkit
next to Arc. Arc calls MATLAB MCP internally when `matlab-mcp-server` is
installed (`run-matlab-if-present`), and Simulink tools when
`EE_SIMULINK_TOOLS_JSON` points at toolkit `tools.json`
(`run-simulink-if-present`). Peer Copilot / `model_*` scalars stay unverified
until Arc recomputes them ([`../ARCHITECTURE.md`](../ARCHITECTURE.md) §2.2). Product and CI work
with zero MATLAB. See [`ON_THE_HARNESS.md`](../ON_THE_HARNESS.md).

- [Cursor](cursor.md)
- [Claude Code](claude-code.md)
- [OpenAI / Codex](openai.md)
- [ChatGPT desktop](chatgpt-desktop.md)
