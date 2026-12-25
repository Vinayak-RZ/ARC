import { useState } from "react";
import { Command } from "./Command.jsx";

/** Works in any coding agent that can run commands and edit its own MCP configuration. */
const PROMPT = `Connect Arc to yourself on this computer.

Arc is a local electrical engineering workspace (https://github.com/Vinayak-RZ/ARC). It is already installed, and its command is electrical-engineer.

1. Find the full path of electrical-engineer. Look in this project's .venv first, then on PATH.
2. Add an MCP server called electrical-engineer to your own MCP configuration. Use stdio, that full path as the command, and mcp as the only argument. Keep every server I already have.
3. Check that it starts and lists its tools. If I need to restart you first, tell me.
4. Run "electrical-engineer hosts doctor" and tell me which simulators are missing. Ask me before you install anything.

From then on, use Arc's tools for electrical engineering numbers. If Arc marks a result unchecked, tell me it is unchecked.`;

const MCP_JSON = `{
  "mcpServers": {
    "electrical-engineer": { "command": "electrical-engineer", "args": ["mcp"] }
  }
}`;
const MCP_TOML = `[mcp_servers.electrical_engineer]
command = "electrical-engineer"
args = ["mcp"]`;

/** Manual steps are from docs/hosts/*.md. */
const WAYS = [
  { id: "prompt", label: "Let my agent do it", how: "Paste this into your coding agent. It finds Arc, connects itself and reports back.", text: PROMPT },
  { id: "claude", label: "Claude Code", how: "Run this in your homework folder:", text: "claude mcp add electrical-engineer -- electrical-engineer mcp" },
  { id: "cursor", label: "Cursor", how: "Add this to .cursor/mcp.json in your homework folder:", text: MCP_JSON },
  { id: "codex", label: "Codex", how: "Add this to ~/.codex/config.toml:", text: MCP_TOML },
  { id: "chatgpt", label: "ChatGPT desktop", how: "Open Settings, then MCP servers, then Add server, choose STDIO and use this command:", text: "electrical-engineer mcp" },
];

export function AssistantConnect() {
  const [way, setWay] = useState("prompt");
  const pick = WAYS.find((w) => w.id === way);
  return (
    <div className="su-connect">
      <div className="su-hosts" role="group" aria-label="How to connect">
        {WAYS.map((w) => (
          <button key={w.id} type="button" className="chip" aria-pressed={way === w.id} onClick={() => setWay(w.id)}>
            {w.label}
          </button>
        ))}
      </div>
      <p>{pick.how}</p>
      <Command key={pick.id} text={pick.text} block={pick.text.includes("\n")} wrap={way === "prompt"} label={way === "prompt" ? "Copy prompt" : undefined} />
      <p className="su-note">
        {way === "prompt"
          ? "It needs an agent that can run commands on this computer. A chat in the browser cannot reach Arc."
          : "If it cannot find electrical-engineer, use the full path to it inside your Python environment."}{" "}
        Arc cannot see whether an assistant is connected, so check inside the assistant.
      </p>
    </div>
  );
}
