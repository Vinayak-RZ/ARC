# Future ideas

Ideas worth keeping that nobody has scheduled. An idea moves to an issue or an ADR when someone picks it up.

## Connect MATLAB through Arc's MCP server

**Idea:** a student connects one MCP server, Arc, and gets MATLAB through it. No second MATLAB server to set up beside it.

**What exists today**

- [ADR-0016](../../DECISIONS.md) already chose this shape: the assistant talks only to Arc, and Arc calls the MATLAB MCP server itself.
- The client is `src/electrical_engineer/matlab_mcp.py`, used by the `run-matlab-if-present` step. It looks for `matlab-mcp-server` on PATH.
- MATLAB tools are deliberately not listed to the assistant, and Arc works without MATLAB.

**What is missing**

1. It does not work on Windows. The client calls `select` on a pipe, which Windows does not support (reported by an audit with a stub server, December 2026).
2. The Engines page always shows MATLAB as not installed, because `/api/engines` never looks for it.
3. The setup guide has no MATLAB step.
4. Nobody has tried it against a licensed MATLAB. Tests use a fake server.

**Open question:** should an assistant be able to ask for MATLAB directly, for example through one Arc tool? ADR-0016 says no new tool, to keep the tool list short and to stop unchecked MATLAB numbers from looking checked. Changing that needs a new ADR.

**Rule that stays either way:** a MATLAB number is `unchecked` until an Arc engine recomputes it.
