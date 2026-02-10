# AgentSI — AI Agent Framework for VS Code

🤖 An AI agent that lives inside VS Code. Uses GitHub Copilot's LLM API or direct API keys (Claude, OpenAI, Perplexity, Gemini, custom endpoints) as its brain, with persistent memory, file operations, terminal execution, and an autonomous agent loop.

## Features

- **🧠 Multiple LLM Providers** — Copilot (zero config), OpenAI, Claude, Perplexity, Gemini, or any OpenAI-compatible endpoint
- **💾 Persistent Memory** — Workspace-based markdown files that survive across sessions
- **🔧 Tool Execution** — Read/write files, run terminal commands, search workspace
- **🔄 Agent Loop** — Plan → execute → observe → repeat until task is done
- **💬 Chat UI** — Clean webview sidebar with markdown rendering and tool status
- **🔒 Secure** — API keys in VS Code SecretStorage, path traversal prevention, command safety

## Quick Start

1. Install the extension
2. Press `Cmd+Shift+A` (Mac) or `Ctrl+Shift+A` to open AgentSI
3. Start chatting! By default, it uses GitHub Copilot (no API key needed)

### Using API Keys

1. Run `AgentSI: Set API Key` from the command palette
2. Select your provider (OpenAI, Claude, Perplexity, Gemini, Custom)
3. Enter your API key (stored securely in VS Code SecretStorage)

## Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `agentsi.provider` | `copilot` | LLM provider |
| `agentsi.model` | `""` | Model name (empty = provider default) |
| `agentsi.customEndpoint` | `""` | Custom OpenAI-compatible endpoint |
| `agentsi.temperature` | `0.7` | LLM temperature |
| `agentsi.maxTokens` | `4096` | Max tokens per response |
| `agentsi.maxIterations` | `25` | Max agent loop iterations |
| `agentsi.autoApprove` | `reads` | Auto-approve level (none/reads/all) |

## Architecture

```
Brain (LLM) ←→ Agent Loop ←→ Tools (File/Terminal/Search)
                    ↕                    ↕
               Chat UI (Webview)    Memory (Workspace Files)
```

## Available Tools

- **read_file** — Read workspace files (with line range support)
- **write_file** — Create/overwrite/append to files
- **edit_file** — Find-and-replace in files
- **run_command** — Execute shell commands
- **search_workspace** — Full-text search across workspace

## Memory

AgentSI stores memory in `.agentsi/` in your workspace:
- `memory.md` — Long-term memory
- `history/YYYY-MM-DD.md` — Daily conversation logs
- `plans/current.md` — Active plans

## Development

```bash
npm install
npm run build
npm test
npm run package  # Creates .vsix
```

## License

MIT
