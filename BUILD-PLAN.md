# AgentSI — Build Plan

> An AI agent framework as a VS Code extension. Copilot LLM access OR direct API keys as the brain, with persistent memory, tool execution, and an autonomous agent loop.

---

## Architecture Overview

```
┌─────────────────────────────────────────────┐
│                  VS Code Extension Host      │
│                                              │
│  ┌──────────┐  ┌──────────┐  ┌───────────┐  │
│  │  Brain    │  │  Memory  │  │   Tools   │  │
│  │ (LLM)    │  │ (Files)  │  │ (FS+Term) │  │
│  └────┬─────┘  └────┬─────┘  └─────┬─────┘  │
│       │              │              │         │
│       └──────────┬───┴──────────────┘         │
│                  │                            │
│           ┌──────▼──────┐                     │
│           │ Agent Loop  │                     │
│           │ plan→exec→  │                     │
│           │ observe→rep │                     │
│           └──────┬──────┘                     │
│                  │                            │
│           ┌──────▼──────┐                     │
│           │  Chat UI    │                     │
│           │  (Webview)  │                     │
│           └─────────────┘                     │
└─────────────────────────────────────────────┘
```

### Core Interface

```typescript
interface LLMProvider {
  id: string;
  name: string;
  chat(messages: Message[], options?: ChatOptions): Promise<string>;
  streamChat?(messages: Message[], options?: ChatOptions): AsyncIterable<string>;
  dispose(): void;
}

interface Message {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

interface ChatOptions {
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  signal?: AbortSignal;
}

interface Tool {
  name: string;
  description: string;
  parameters: JSONSchema;
  execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
}

interface ToolResult {
  output: string;
  error?: string;
  artifacts?: Array<{ type: string; uri: string }>;
}

interface MemoryStore {
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
  list(directory?: string): Promise<string[]>;
  getContext(): Promise<string>; // Returns formatted memory for system prompt
}
```

---

## Phase 1: Project Foundation & Extension Shell

**Goal:** Working VS Code extension that activates, shows a command, and has full CI/test infrastructure.

### Deliverables
- [ ] Extension activates and registers commands
- [ ] `agentsi.start` command opens a chat panel (empty webview)
- [ ] Full test infrastructure (unit + integration + e2e)
- [ ] CI pipeline (GitHub Actions)
- [ ] Linting, formatting, pre-commit hooks

### Implementation Steps

1. **Scaffold with `yo code`** (or manual setup)
   - TypeScript, strict mode, ESM-compatible
   - `package.json` with `activationEvents`, `contributes.commands`

2. **Extension entry point** (`src/extension.ts`)
   ```typescript
   export function activate(context: vscode.ExtensionContext) {
     context.subscriptions.push(
       vscode.commands.registerCommand('agentsi.start', () => {
         // Phase 2: open chat panel
         vscode.window.showInformationMessage('AgentSI activated');
       })
     );
   }
   ```

3. **Test infrastructure**
   - Unit tests: Vitest (fast, no VS Code dependency, mock everything)
   - Integration tests: `@vscode/test-electron` (real VS Code instance)
   - E2e tests: Phase 7 (full agent loop scenarios)
   - Coverage: `vitest --coverage` with c8/istanbul

4. **CI/CD**
   - GitHub Actions: lint → unit test → integration test → package
   - `vsce package` to produce `.vsix`

### Test Strategy
| Test | What | How |
|------|------|-----|
| Unit | Extension exports `activate`/`deactivate` | Vitest, mock `vscode` |
| Integration | Command registered and executable | `@vscode/test-electron` |

### Files Created
```
src/extension.ts
src/test/unit/extension.test.ts
src/test/integration/extension.test.ts
src/test/integration/runTest.ts
.github/workflows/ci.yml
```

---

## Phase 2: Brain — LLM Provider System

**Goal:** Abstracted LLM provider that can chat via Copilot, API keys, or custom endpoints. Swappable at runtime.

### Deliverables
- [ ] `LLMProvider` interface implemented for all 3 modes
- [ ] Provider registry with runtime switching
- [ ] API keys stored in VS Code `SecretStorage`
- [ ] Settings UI via `contributes.configuration`
- [ ] Streaming support where available

### Implementation Steps

1. **Provider interface** (`src/brain/types.ts`)
   - `Message`, `ChatOptions`, `LLMProvider` as defined above

2. **Copilot provider** (`src/brain/copilot-provider.ts`)
   ```typescript
   class CopilotProvider implements LLMProvider {
     async chat(messages: Message[]): Promise<string> {
       const models = await vscode.lm.selectChatModels({ family: 'gpt-4o' });
       if (!models.length) throw new NoModelError('No Copilot models available');
       const chatMessages = messages.map(m =>
         m.role === 'user'
           ? vscode.LanguageModelChatMessage.User(m.content)
           : vscode.LanguageModelChatMessage.Assistant(m.content)
       );
       const response = await models[0].sendRequest(chatMessages);
       let result = '';
       for await (const chunk of response.text) { result += chunk; }
       return result;
     }
   }
   ```
   - **Edge cases:** No Copilot subscription, model unavailable, rate limits, corporate proxy blocking
   - **Fallback:** Graceful error → suggest switching to API mode

3. **API provider** (`src/brain/api-provider.ts`)
   - OpenAI-compatible HTTP client (works for OpenAI, Perplexity, Gemini via compatibility layer)
   - Claude provider uses Anthropic's messages API format
   - Provider-specific adapters:
     - `openai-adapter.ts` — OpenAI, Perplexity, Gemini (OpenAI-compatible)
     - `anthropic-adapter.ts` — Claude (different message format)
   - Streaming via SSE parsing
   - Retry with exponential backoff (429, 500, 503)
   - Request timeout (configurable, default 60s)
   - **Proxy support:** Respect `http.proxy` VS Code setting + `HTTP_PROXY` env var

4. **Custom endpoint provider** (`src/brain/custom-provider.ts`)
   - Accepts any OpenAI-compatible URL
   - Optional auth header (Bearer token or custom)
   - Works with: Azure OpenAI, AWS Bedrock (via gateway), Ollama, LM Studio, vLLM

5. **Provider registry** (`src/brain/registry.ts`)
   ```typescript
   class ProviderRegistry {
     private providers = new Map<string, LLMProvider>();
     register(provider: LLMProvider): void;
     get(id: string): LLMProvider;
     getActive(): LLMProvider;
     setActive(id: string): void;
     list(): ProviderInfo[];
   }
   ```

6. **Secret storage** (`src/brain/secrets.ts`)
   - Wrap `vscode.SecretStorage` for API keys
   - Per-provider key storage
   - Migration from settings.json if user accidentally put key there (warn + move)

7. **Settings** (in `package.json` `contributes.configuration`)
   ```json
   {
     "agentsi.provider": { "type": "string", "enum": ["copilot", "openai", "claude", "perplexity", "gemini", "custom"], "default": "copilot" },
     "agentsi.model": { "type": "string", "default": "" },
     "agentsi.customEndpoint": { "type": "string", "default": "" },
     "agentsi.temperature": { "type": "number", "default": 0.7 },
     "agentsi.maxTokens": { "type": "number", "default": 4096 },
     "agentsi.timeout": { "type": "number", "default": 60 }
   }
   ```

### Test Strategy
| Test | What | How |
|------|------|-----|
| Unit | Message formatting per provider | Vitest, no network |
| Unit | Retry logic | Vitest, mock fetch with failures |
| Unit | SSE stream parsing | Vitest, mock ReadableStream |
| Unit | Secret storage wrapper | Vitest, mock SecretStorage |
| Unit | Provider registry switching | Vitest |
| Integration | Copilot provider with real vscode.lm | @vscode/test-electron (needs Copilot) |
| Integration | API provider with mock HTTP server | Vitest + msw (Mock Service Worker) |
| Integration | Settings ↔ provider sync | @vscode/test-electron |

### Edge Cases to Handle
- No internet → timeout with clear error message
- Invalid API key → 401 → prompt to re-enter key
- Rate limited → 429 → exponential backoff, show progress
- Model not found → list available models, suggest alternatives
- Corporate proxy → respect VS Code proxy settings
- Copilot not installed → detect, suggest install or switch mode
- Token limit exceeded → truncate conversation history intelligently
- Streaming interrupted → partial response handling

### Files Created
```
src/brain/types.ts
src/brain/copilot-provider.ts
src/brain/api-provider.ts
src/brain/custom-provider.ts
src/brain/anthropic-adapter.ts
src/brain/openai-adapter.ts
src/brain/registry.ts
src/brain/secrets.ts
src/test/unit/brain/copilot-provider.test.ts
src/test/unit/brain/api-provider.test.ts
src/test/unit/brain/registry.test.ts
src/test/unit/brain/secrets.test.ts
src/test/integration/brain/api-provider.test.ts
```

---

## Phase 3: Memory — Persistent Workspace Files

**Goal:** Agent can read/write markdown files in workspace for persistent memory across sessions.

### Deliverables
- [ ] `MemoryStore` reads/writes `.agentsi/` directory in workspace
- [ ] Auto-loads context on agent start
- [ ] Conversation history persisted
- [ ] Memory summarization (when context window fills up)

### Implementation Steps

1. **Memory store** (`src/memory/store.ts`)
   ```typescript
   class WorkspaceMemoryStore implements MemoryStore {
     private basePath: string; // ${workspaceRoot}/.agentsi/

     async read(relativePath: string): Promise<string | null>;
     async write(relativePath: string, content: string): Promise<void>;
     async list(directory?: string): Promise<string[]>;
     async getContext(): Promise<string>; // Formatted for system prompt injection
   }
   ```

2. **File structure convention**
   ```
   .agentsi/
   ├── memory.md          # Long-term memory (agent curates)
   ├── history/
   │   └── 2026-02-09.md  # Daily conversation logs
   ├── plans/
   │   └── current.md     # Active plan
   └── config.md          # Agent-specific notes
   ```

3. **Conversation history** (`src/memory/history.ts`)
   - Append-only log per day
   - Structured format: timestamps, roles, content
   - Auto-rotate: new file per day
   - Load recent N messages on restart

4. **Context builder** (`src/memory/context.ts`)
   - Reads memory.md + recent history
   - Fits within token budget (configurable)
   - Priority: system prompt > memory.md > recent history > older history
   - Token counting: tiktoken for OpenAI models, estimate for others

5. **Memory summarization** (`src/memory/summarizer.ts`)
   - When history exceeds threshold, summarize older conversations
   - Use the active LLM to generate summary
   - Replace detailed history with summary + keep recent detail

### Test Strategy
| Test | What | How |
|------|------|-----|
| Unit | Read/write/list operations | Vitest, mock fs (memfs) |
| Unit | Context builder token budgeting | Vitest |
| Unit | History rotation logic | Vitest, mock dates |
| Unit | Summarization prompt generation | Vitest |
| Integration | Real file operations in temp workspace | Vitest, tmp directory |
| Integration | Context loading on activation | @vscode/test-electron |

### Edge Cases
- No workspace open → use global storage path
- Workspace is read-only → warn, use in-memory fallback
- `.agentsi/` in `.gitignore` → auto-add on first run (with user consent)
- Corrupted files → graceful recovery, log warning
- Concurrent writes (multi-window) → file locking or last-write-wins with conflict detection
- Very large memory files → lazy loading, streaming reads

### Files Created
```
src/memory/types.ts
src/memory/store.ts
src/memory/history.ts
src/memory/context.ts
src/memory/summarizer.ts
src/test/unit/memory/store.test.ts
src/test/unit/memory/history.test.ts
src/test/unit/memory/context.test.ts
src/test/integration/memory/store.test.ts
```

---

## Phase 4: Tools — File Operations & Terminal Execution

**Goal:** Agent can read/write files and execute terminal commands via VS Code APIs.

### Deliverables
- [ ] File read tool (with glob support)
- [ ] File write/edit tool
- [ ] Terminal execution tool
- [ ] Tool registry with JSON Schema validation
- [ ] Safety guardrails (confirmation for destructive ops)

### Implementation Steps

1. **Tool interface** (`src/tools/types.ts`)
   - As defined in architecture overview
   - JSON Schema for parameter validation (use `ajv`)

2. **File read tool** (`src/tools/file-read.ts`)
   ```typescript
   {
     name: 'read_file',
     description: 'Read contents of a file in the workspace',
     parameters: {
       type: 'object',
       properties: {
         path: { type: 'string', description: 'Relative path from workspace root' },
         startLine: { type: 'number' },
         endLine: { type: 'number' }
       },
       required: ['path']
     }
   }
   ```
   - Supports: text files, partial reads (line ranges), glob patterns for listing
   - Binary detection → return metadata only
   - Size limit → truncate with warning

3. **File write tool** (`src/tools/file-write.ts`)
   - Create new files, overwrite existing, append mode
   - Create parent directories automatically
   - Diff preview before write (optional, configurable)
   - **Edit mode:** Find-and-replace within file (surgical edits)

4. **Terminal tool** (`src/tools/terminal.ts`)
   ```typescript
   {
     name: 'run_command',
     description: 'Execute a shell command in the workspace',
     parameters: {
       path: { type: 'string', description: 'Command to execute' },
       cwd: { type: 'string', description: 'Working directory' },
       timeout: { type: 'number', default: 30000 }
     }
   }
   ```
   - Uses `vscode.Terminal` API for visible execution OR `child_process` for background
   - Capture stdout/stderr
   - Timeout handling (default 30s, configurable)
   - Working directory: workspace root by default

5. **Tool registry** (`src/tools/registry.ts`)
   ```typescript
   class ToolRegistry {
     register(tool: Tool): void;
     get(name: string): Tool;
     list(): Tool[];
     getSchemas(): ToolSchema[]; // For LLM function calling
     execute(name: string, args: unknown, context: ToolContext): Promise<ToolResult>;
   }
   ```

6. **Safety layer** (`src/tools/safety.ts`)
   - **Allowlist mode:** Only workspace files (no `/etc/passwd`)
   - **Command blocklist:** Configurable blocked commands (e.g., `rm -rf /`, `sudo`)
   - **Confirmation dialog:** Destructive operations require user approval
   - **Sandboxing:** Commands run in workspace root, no path traversal
   - Settings: `agentsi.autoApprove` (none | reads | all)

### Test Strategy
| Test | What | How |
|------|------|-----|
| Unit | File read with various encodings | Vitest, memfs |
| Unit | File write creates directories | Vitest, memfs |
| Unit | Path traversal blocked | Vitest |
| Unit | Command blocklist matching | Vitest |
| Unit | Tool schema validation | Vitest, ajv |
| Unit | Timeout handling | Vitest, mock timers |
| Integration | Real file operations | Vitest, tmp dir |
| Integration | Terminal command execution | @vscode/test-electron |
| Integration | Safety confirmation dialog | @vscode/test-electron |

### Edge Cases
- Path traversal attempts (`../../../etc/passwd`) → blocked
- Binary files → detect and refuse or return metadata
- Very large files → streaming read, configurable limit (default 100KB)
- Long-running commands → timeout + kill signal
- Command produces infinite output → buffer limit
- Permission denied → clear error
- Terminal not available (remote SSH) → fallback to `child_process`
- Windows vs macOS vs Linux path handling

### Files Created
```
src/tools/types.ts
src/tools/file-read.ts
src/tools/file-write.ts
src/tools/terminal.ts
src/tools/registry.ts
src/tools/safety.ts
src/test/unit/tools/file-read.test.ts
src/test/unit/tools/file-write.test.ts
src/test/unit/tools/terminal.test.ts
src/test/unit/tools/safety.test.ts
src/test/integration/tools/terminal.test.ts
```

---

## Phase 5: Agent Loop — The Core Engine

**Goal:** System prompt + plan → execute tools → observe results → repeat until done.

### Deliverables
- [ ] Agent loop with configurable system prompt
- [ ] Tool call parsing from LLM responses
- [ ] Observation → next action cycle
- [ ] Stop conditions (task complete, max iterations, user cancel)
- [ ] Streaming output to UI

### Implementation Steps

1. **System prompt** (`src/agent/prompts.ts`)
   ```typescript
   function buildSystemPrompt(memory: string, tools: ToolSchema[]): string {
     return `You are AgentSI, an AI assistant running inside VS Code.
   
   ## Available Tools
   ${formatToolSchemas(tools)}
   
   ## Memory
   ${memory}
   
   ## Rules
   - Use tools to accomplish tasks
   - Think step by step
   - Ask for clarification when needed
   - Report what you did after completing a task
   `;
   }
   ```

2. **Tool call parser** (`src/agent/parser.ts`)
   - Parse function calls from LLM response
   - Support formats:
     - OpenAI function calling (native JSON)
     - XML-style tool calls (for models without native function calling)
     - Markdown code block tool calls (fallback)
   - Validate parsed args against tool schema

3. **Agent loop** (`src/agent/loop.ts`)
   ```typescript
   class AgentLoop {
     private running = false;
     private iteration = 0;
     private maxIterations: number; // configurable, default 25

     async run(userMessage: string): Promise<void> {
       this.running = true;
       const messages: Message[] = [
         { role: 'system', content: this.buildSystemPrompt() },
         ...this.history,
         { role: 'user', content: userMessage }
       ];

       while (this.running && this.iteration < this.maxIterations) {
         const response = await this.provider.chat(messages);
         messages.push({ role: 'assistant', content: response });
         this.emit('response', response);

         const toolCalls = this.parser.parse(response);
         if (!toolCalls.length) break; // No tools = task complete

         for (const call of toolCalls) {
           const result = await this.tools.execute(call.name, call.args, this.context);
           messages.push({ role: 'tool', content: result.output, toolCallId: call.id });
           this.emit('toolResult', { call, result });
         }
         this.iteration++;
       }
       this.running = false;
     }

     stop(): void { this.running = false; }
   }
   ```

4. **Event emitter** (`src/agent/events.ts`)
   - `response` — LLM text response
   - `toolCall` — tool invocation starting
   - `toolResult` — tool execution complete
   - `error` — error occurred
   - `complete` — agent loop finished
   - `thinking` — agent is processing (for UI spinner)

5. **Conversation management** (`src/agent/conversation.ts`)
   - Track conversation history
   - Token window management (drop old messages when approaching limit)
   - Save to memory store periodically
   - New conversation / continue conversation

### Test Strategy
| Test | What | How |
|------|------|-----|
| Unit | Tool call parsing (all formats) | Vitest |
| Unit | System prompt generation | Vitest |
| Unit | Loop stops at max iterations | Vitest, mock provider |
| Unit | Loop stops when no tool calls | Vitest, mock provider |
| Unit | Token window management | Vitest |
| Unit | Event emission order | Vitest |
| Integration | Full loop with mock LLM + real tools | Vitest, tmp workspace |
| E2E | User message → tool execution → response | @vscode/test-electron |

### Edge Cases
- LLM returns malformed tool call → retry with error context
- Tool execution fails → feed error back to LLM, let it recover
- Infinite loop (agent keeps calling same tool) → detect repetition, break
- User cancels mid-execution → abort signal propagation
- Context window overflow → summarize and continue
- Multiple tool calls in single response → parallel or sequential execution (configurable)
- LLM hallucinates tool that doesn't exist → clear error message back to LLM

### Files Created
```
src/agent/types.ts
src/agent/prompts.ts
src/agent/parser.ts
src/agent/loop.ts
src/agent/events.ts
src/agent/conversation.ts
src/test/unit/agent/parser.test.ts
src/test/unit/agent/loop.test.ts
src/test/unit/agent/prompts.test.ts
src/test/unit/agent/conversation.test.ts
src/test/e2e/agent-loop.test.ts
```

---

## Phase 6: Chat UI — Webview Panel

**Goal:** Chat interface in VS Code sidebar/panel for interacting with the agent.

### Deliverables
- [ ] Webview-based chat panel
- [ ] Markdown rendering for responses
- [ ] Tool execution visualization (collapsible)
- [ ] Streaming response display
- [ ] Provider/model selector in UI
- [ ] Conversation history browser

### Implementation Steps

1. **Webview provider** (`src/ui/chat-panel.ts`)
   - `vscode.WebviewViewProvider` for sidebar
   - CSP-compliant HTML
   - Message passing: extension ↔ webview via `postMessage`

2. **Chat UI** (`src/ui/webview/`)
   - Vanilla HTML/CSS/JS (no framework — keeps bundle small, fast)
   - Or: Preact/Lit if complexity warrants (evaluate in Phase 6)
   - Components:
     - Message list (user/assistant/tool results)
     - Input box with send button
     - Status bar (provider, model, token count)
     - Tool call accordion (expandable details)

3. **Message protocol** (`src/ui/protocol.ts`)
   ```typescript
   // Extension → Webview
   type ToWebview =
     | { type: 'addMessage'; message: ChatMessage }
     | { type: 'streamChunk'; text: string }
     | { type: 'toolExecution'; tool: string; status: 'start' | 'done'; result?: string }
     | { type: 'status'; provider: string; model: string }
     | { type: 'error'; message: string };

   // Webview → Extension
   type ToExtension =
     | { type: 'sendMessage'; text: string }
     | { type: 'stopAgent' }
     | { type: 'clearHistory' }
     | { type: 'changeProvider'; provider: string };
   ```

4. **Markdown rendering**
   - Use `marked` for markdown → HTML
   - Syntax highlighting with `highlight.js` (subset of languages)
   - Sanitize HTML output (DOMPurify)

5. **Theming**
   - Use VS Code CSS variables (`--vscode-editor-background`, etc.)
   - Automatic dark/light/high-contrast support

### Test Strategy
| Test | What | How |
|------|------|-----|
| Unit | Message protocol serialization | Vitest |
| Unit | Markdown rendering | Vitest, jsdom |
| Integration | Webview ↔ extension message passing | @vscode/test-electron |
| E2E | Send message → see response in UI | @vscode/test-electron + screenshots |

### Files Created
```
src/ui/chat-panel.ts
src/ui/protocol.ts
src/ui/webview/index.html
src/ui/webview/style.css
src/ui/webview/main.js
src/test/unit/ui/protocol.test.ts
src/test/integration/ui/chat-panel.test.ts
```

---

## Phase 7: Integration & End-to-End Testing

**Goal:** Full system tests, polishing, error handling, and documentation.

### Deliverables
- [ ] E2E test suite (full agent scenarios)
- [ ] Error recovery testing
- [ ] Performance benchmarks
- [ ] User documentation (README, CHANGELOG)
- [ ] Extension marketplace metadata

### E2E Test Scenarios

1. **Happy path:** User sends "create a hello.txt file" → agent calls write_file → file exists
2. **Multi-step:** User sends "read package.json and add a test script" → agent reads → edits → confirms
3. **Provider switching:** Switch from Copilot to API mode mid-conversation
4. **Memory persistence:** Start conversation → restart extension → memory preserved
5. **Error recovery:** LLM returns invalid tool call → agent recovers
6. **Cancellation:** User stops agent mid-execution → clean shutdown
7. **Large context:** Conversation exceeds token limit → summarization kicks in

### Performance Targets
- Extension activation: < 200ms
- First response (after LLM): < 100ms rendering
- Memory load: < 50ms for typical workspace
- File operations: < 10ms per file

### Files Created
```
src/test/e2e/scenarios/
src/test/e2e/helpers/
docs/
CHANGELOG.md
```

---

## Phase 8: Polish & Marketplace Preparation

### Deliverables
- [ ] Extension icon and branding
- [ ] Marketplace listing (description, screenshots, categories)
- [ ] Keyboard shortcuts (`Ctrl+Shift+A` → open AgentSI)
- [ ] Status bar item (shows active provider/model)
- [ ] Welcome/onboarding experience (first-run walkthrough)
- [ ] Settings validation and migration
- [ ] Telemetry (opt-in, respects VS Code telemetry settings)

### Marketplace Metadata
```json
{
  "categories": ["AI", "Chat", "Other"],
  "keywords": ["ai", "agent", "copilot", "claude", "openai", "automation"],
  "preview": true
}
```

---

## Dependency Summary

### Runtime Dependencies
| Package | Purpose | Size Impact |
|---------|---------|-------------|
| `marked` | Markdown rendering | ~40KB |
| `ajv` | JSON Schema validation | ~120KB |
| `dompurify` | HTML sanitization | ~30KB |

### Dev Dependencies
| Package | Purpose |
|---------|---------|
| `vitest` | Unit/integration testing |
| `@vscode/test-electron` | VS Code integration tests |
| `@vscode/vsce` | Extension packaging |
| `typescript` | Language |
| `eslint` + `@typescript-eslint/*` | Linting |
| `prettier` | Formatting |
| `esbuild` | Bundling |
| `msw` | API mocking for tests |
| `memfs` | Filesystem mocking |
| `husky` + `lint-staged` | Pre-commit hooks |

---

## Project Timeline Estimate

| Phase | Effort | Dependencies |
|-------|--------|-------------|
| Phase 1: Foundation | 2-3 days | None |
| Phase 2: Brain | 4-5 days | Phase 1 |
| Phase 3: Memory | 2-3 days | Phase 1 |
| Phase 4: Tools | 3-4 days | Phase 1 |
| Phase 5: Agent Loop | 4-5 days | Phases 2, 3, 4 |
| Phase 6: Chat UI | 3-4 days | Phase 5 |
| Phase 7: E2E Testing | 2-3 days | Phase 6 |
| Phase 8: Polish | 2-3 days | Phase 7 |
| **Total** | **~22-30 days** | |

> Phases 2, 3, 4 can be developed in parallel after Phase 1.

---

## Key Design Decisions

1. **Copilot-first:** Default to `vscode.lm` API — zero config, works behind corporate firewalls
2. **No framework for UI:** Vanilla HTML keeps the extension lightweight and fast
3. **File-based memory:** No database dependency, works everywhere, git-friendly
4. **Vitest over Jest:** Faster, better ESM support, compatible with VS Code extension testing
5. **esbuild over webpack:** Faster builds, simpler config
6. **Tool call format flexibility:** Support multiple formats since different LLMs return tool calls differently
7. **Safety by default:** All destructive operations require confirmation unless explicitly auto-approved

---

## Security Considerations

- API keys in `SecretStorage` only (never in settings.json or files)
- Webview CSP: restrict script sources, no inline scripts
- Tool execution sandboxed to workspace
- No telemetry without explicit opt-in
- No network calls except to configured LLM endpoints
- Path traversal prevention on all file operations
- Command injection prevention in terminal tool
