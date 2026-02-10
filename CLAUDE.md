# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

AgentSI is a VS Code extension that provides an AI agent with persistent memory, file operations, terminal execution, and an autonomous agent loop. It supports multiple LLM providers: GitHub Copilot (default, zero-config), OpenAI, Claude, Perplexity, Gemini, and custom OpenAI-compatible endpoints.

## Build & Dev Commands

```bash
npm install              # Install dependencies
npm run build            # Bundle with esbuild → dist/extension.js
npm run watch            # Build in watch mode
npm run lint             # ESLint on src/
npm run format           # Prettier on src/**/*.ts
npm test                 # Run unit + e2e tests (vitest)
npm run test:watch       # Vitest in watch mode
npm run test:coverage    # Tests with v8 coverage (80% threshold)
npm run package          # Build .vsix for distribution (vsce package)
```

To run a single test file:
```bash
npx vitest run src/test/unit/brain/api-provider.test.ts
```

To debug the extension: press F5 in VS Code to launch the Extension Development Host.

## Architecture

The extension follows a layered architecture with four core subsystems connected by the agent loop:

```
extension.ts (entry point — wires everything together)
    ├── brain/     → LLM provider abstraction
    ├── agent/     → Agent loop, tool call parsing, prompt building
    ├── tools/     → File I/O, terminal, search (sandboxed to workspace)
    ├── memory/    → Persistent workspace-based markdown files (.agentsi/)
    └── ui/        → Webview chat panel + message protocol
```

### Brain (src/brain/)
- `LLMProvider` interface (`types.ts`): `chat()` + optional `streamChat()`, used by all providers
- `ProviderRegistry`: holds registered providers, one active at a time, switchable at runtime
- `CopilotProvider`: uses `vscode.lm.selectChatModels()` — no API key needed
- `ApiProvider`: single class handling both OpenAI-format and Anthropic-format APIs via a `format` field (`'openai' | 'anthropic'`). OpenAI format serves OpenAI, Perplexity, Gemini; Anthropic format serves Claude
- `CustomProvider`: wraps any OpenAI-compatible endpoint URL
- `SecretStore`: thin wrapper around `vscode.SecretStorage` for per-provider API key management

### Agent Loop (src/agent/)
- `Agent.run(userMessage)` is the main loop: builds system prompt → calls LLM → parses tool calls → executes → feeds results back → repeats until no more tool calls or max iterations reached
- `parser.ts` extracts tool calls from LLM text responses in three formats: JSON `{"tool_calls": [...]}`, XML `<tool_call name="...">`, and markdown `` ```tool_call `` blocks
- `prompts.ts` builds the system prompt with tool schemas and memory context, instructing the LLM to use XML-style `<tool_call>` tags
- Agent emits typed events (`AgentEvent`) consumed by both the UI and the status bar

### Tools (src/tools/)
- `Tool` interface: `name`, `description`, `parameters` (JSON Schema), `execute(args, context)`
- `ToolRegistry`: register/get/execute, returns `ToolResult` with `output` and optional `error`
- Five built-in tools: `read_file`, `write_file`, `edit_file`, `run_command`, `search_workspace`
- All file tools use `resolveSafe()` to prevent path traversal outside workspace root
- Tool args are passed as `Record<string, unknown>` from parsed LLM output

### Memory (src/memory/)
- `WorkspaceMemory` stores files under `{workspaceRoot}/.agentsi/`
- Layout: `memory.md` (long-term), `history/YYYY-MM-DD.md` (daily logs), `plans/current.md`
- `getContext()` concatenates memory + today's history + current plan for system prompt injection
- `initialize()` creates the `.agentsi/` directory structure on first use

### UI (src/ui/)
- `ChatPanelProvider` is a `WebviewViewProvider` for the sidebar
- Chat HTML is inline in `chat-panel.ts` (vanilla HTML/CSS/JS, no framework)
- `protocol.ts` defines typed message contracts: `ToWebview` (extension→webview) and `ToExtension` (webview→extension)
- Webview communicates via `postMessage`; uses VS Code CSS variables for theming

## Testing

- **Framework**: Vitest with `vscode` module mocked via path alias in `vitest.config.ts` → `src/test/__mocks__/vscode.ts`
- **Unit tests**: `src/test/unit/**/*.test.ts` — mock all external deps
- **E2E tests**: `src/test/e2e/**/*.test.ts` — agent loop scenarios with mock LLM + real tool execution
- **Integration tests**: `src/test/integration/` — excluded from vitest, run separately via `@vscode/test-electron`
- **Mocking**: `memfs` for filesystem, `msw` for HTTP APIs
- Coverage thresholds: 80% statements/functions/lines, 75% branches

## Key Conventions

- Bundled with esbuild as a single CJS file (`dist/extension.js`), `vscode` is external
- TypeScript strict mode with `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`
- ESLint: `@typescript-eslint/no-explicit-any` is a warning (not error); unused args prefixed with `_` are allowed
- Pre-commit hooks via husky + lint-staged (eslint --fix + prettier on `.ts` files)
- The extension entry point is `src/extension.ts` with `activate()` and `deactivate()` exports
