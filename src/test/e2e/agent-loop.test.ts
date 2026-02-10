import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

vi.mock('vscode', () => ({
  workspace: {
    workspaceFolders: [{ uri: { fsPath: '/mock' } }],
  },
}));

import { Agent } from '../../agent/agent';
import { ToolRegistry } from '../../tools/tool-registry';
import { readFileTool, writeFileTool } from '../../tools/file-tool';
import { terminalTool } from '../../tools/terminal-tool';
import { searchTool } from '../../tools/search-tool';
import { MemoryStore } from '../../memory/types';
import { LLMProvider } from '../../brain/types';
import { AgentEvent } from '../../agent/types';

function mockMemory(): MemoryStore {
  const files = new Map<string, string>();
  return {
    read: async (p) => files.get(p) ?? null,
    write: async (p, c) => { files.set(p, c); },
    list: async () => [],
    getContext: async () => '',
  };
}

describe('E2E: Agent Loop', () => {
  let tmpDir: string;
  let toolRegistry: ToolRegistry;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentsi-e2e-'));
    toolRegistry = new ToolRegistry();
    toolRegistry.register(readFileTool);
    toolRegistry.register(writeFileTool);
    toolRegistry.register(terminalTool);
    toolRegistry.register(searchTool);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('agent creates a file when asked', async () => {
    // Mock LLM that responds with a write_file tool call, then confirms
    let callCount = 0;
    const provider: LLMProvider = {
      id: 'mock', name: 'Mock',
      chat: async () => {
        callCount++;
        if (callCount === 1) {
          return `I'll create the file.\n<tool_call name="write_file">{"path": "hello.txt", "content": "Hello World!"}</tool_call>`;
        }
        return 'Done! I created hello.txt with "Hello World!" content.';
      },
      dispose: () => {},
    };

    // Override workspace root for tool context
    const origGetContext = mockMemory();
    const agent = new Agent(provider, toolRegistry, origGetContext, { maxIterations: 5, autoApprove: 'all' });

    // Monkey-patch getWorkspaceRoot
    (agent as any).getWorkspaceRoot = async () => tmpDir;

    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('Create a hello.txt file');

    // Verify file was created
    const filePath = path.join(tmpDir, 'hello.txt');
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.readFileSync(filePath, 'utf-8')).toBe('Hello World!');

    // Verify events
    expect(events.filter(e => e.type === 'toolCall')).toHaveLength(1);
    expect(events.filter(e => e.type === 'response')).toHaveLength(2);
    expect(events.some(e => e.type === 'complete')).toBe(true);
  });

  it('agent reads a file and responds', async () => {
    fs.writeFileSync(path.join(tmpDir, 'data.txt'), 'secret info');

    let callCount = 0;
    const provider: LLMProvider = {
      id: 'mock', name: 'Mock',
      chat: async (messages) => {
        callCount++;
        if (callCount === 1) {
          return '<tool_call name="read_file">{"path": "data.txt"}</tool_call>';
        }
        // Second call: LLM has the tool result in context
        const lastMsg = messages[messages.length - 1];
        return `The file contains: ${lastMsg.content}`;
      },
      dispose: () => {},
    };

    const agent = new Agent(provider, toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    (agent as any).getWorkspaceRoot = async () => tmpDir;

    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('Read data.txt');

    const responses = events.filter(e => e.type === 'response') as Array<{ type: 'response'; text: string }>;
    expect(responses.some(r => r.text.includes('secret info'))).toBe(true);
  });

  it('agent handles provider errors gracefully', async () => {
    const provider: LLMProvider = {
      id: 'bad', name: 'Bad',
      chat: async () => { throw new Error('API down'); },
      dispose: () => {},
    };

    const agent = new Agent(provider, toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('hello');

    expect(events.some(e => e.type === 'error')).toBe(true);
    expect(events.some(e => e.type === 'complete')).toBe(true);
  });

  it('agent handles unknown tool gracefully', async () => {
    let callCount = 0;
    const provider: LLMProvider = {
      id: 'mock', name: 'Mock',
      chat: async () => {
        callCount++;
        if (callCount === 1) {
          return '<tool_call name="nonexistent_tool">{"x": 1}</tool_call>';
        }
        return 'I see the tool failed. Let me try differently.';
      },
      dispose: () => {},
    };

    const agent = new Agent(provider, toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    (agent as any).getWorkspaceRoot = async () => tmpDir;

    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('use a fake tool');

    // Should get a toolResult with error, or at least complete without crashing
    const toolResults = events.filter(e => e.type === 'toolResult');
    expect(toolResults.length).toBeGreaterThan(0);
    // The error is in the event
    const hasError = toolResults.some(e => (e as any).error);
    expect(hasError).toBe(true);
  });
});
