import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('vscode', () => ({
  workspace: {
    workspaceFolders: [{ uri: { fsPath: '/mock/workspace' } }],
  },
}));

import { Agent } from '../../../agent/agent';
import { LLMProvider } from '../../../brain/types';
import { ToolRegistry } from '../../../tools/tool-registry';
import { MemoryStore } from '../../../memory/types';
import { AgentEvent } from '../../../agent/types';

function mockProvider(responses: string[]): LLMProvider {
  let i = 0;
  return {
    id: 'mock', name: 'Mock',
    chat: async () => responses[i++] ?? 'done',
    dispose: () => {},
  };
}

function mockMemory(): MemoryStore {
  const files = new Map<string, string>();
  return {
    read: async (p) => files.get(p) ?? null,
    write: async (p, c) => { files.set(p, c); },
    list: async () => [],
    getContext: async () => '',
  };
}

describe('Agent', () => {
  let toolRegistry: ToolRegistry;

  beforeEach(() => {
    toolRegistry = new ToolRegistry();
    toolRegistry.register({
      name: 'test_tool',
      description: 'Test',
      parameters: { type: 'object', properties: { arg: { type: 'string' } } },
      execute: async (args) => ({ output: `got: ${args['arg']}` }),
    });
  });

  it('completes when LLM returns no tool calls', async () => {
    const agent = new Agent(mockProvider(['Just a plain answer']), toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('hello');

    expect(events.some(e => e.type === 'response')).toBe(true);
    expect(events.some(e => e.type === 'complete')).toBe(true);
    expect(agent.isRunning()).toBe(false);
  });

  it('executes tool calls and loops', async () => {
    const provider = mockProvider([
      'Let me use the tool.\n<tool_call name="test_tool">{"arg": "value"}</tool_call>',
      'Done! The tool returned the result.',
    ]);
    const agent = new Agent(provider, toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('do something');

    expect(events.filter(e => e.type === 'toolCall')).toHaveLength(1);
    expect(events.filter(e => e.type === 'toolResult')).toHaveLength(1);
    expect(events.filter(e => e.type === 'response')).toHaveLength(2);
  });

  it('stops at max iterations', async () => {
    const provider = mockProvider(Array(10).fill('<tool_call name="test_tool">{"arg":"x"}</tool_call>'));
    const agent = new Agent(provider, toolRegistry, mockMemory(), { maxIterations: 2, autoApprove: 'all' });
    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('loop forever');

    // Should have at most 2 iterations of tool calls
    expect(events.filter(e => e.type === 'toolCall').length).toBeLessThanOrEqual(2);
  });

  it('stop() halts execution', async () => {
    const agent = new Agent(mockProvider(['<tool_call name="test_tool">{"arg":"x"}</tool_call>']), toolRegistry, mockMemory(), { maxIterations: 10, autoApprove: 'all' });
    agent.stop();
    expect(agent.isRunning()).toBe(false);
  });

  it('clearHistory resets history', async () => {
    const agent = new Agent(mockProvider(['hello']), toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    await agent.run('hi');
    expect(agent.getHistory().length).toBeGreaterThan(0);
    agent.clearHistory();
    expect(agent.getHistory()).toEqual([]);
  });

  it('emits error on provider failure', async () => {
    const badProvider: LLMProvider = {
      id: 'bad', name: 'Bad',
      chat: async () => { throw new Error('Network fail'); },
      dispose: () => {},
    };
    const agent = new Agent(badProvider, toolRegistry, mockMemory(), { maxIterations: 5, autoApprove: 'all' });
    const events: AgentEvent[] = [];
    agent.on(e => events.push(e));

    await agent.run('hi');

    expect(events.some(e => e.type === 'error')).toBe(true);
  });
});
