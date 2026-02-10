import { describe, it, expect, beforeEach } from 'vitest';
import { ToolRegistry } from '../../../tools/tool-registry';
import { Tool } from '../../../tools/types';

function mockTool(name: string): Tool {
  return {
    name,
    description: `${name} tool`,
    parameters: { type: 'object', properties: { arg: { type: 'string' } } },
    execute: async () => ({ output: `${name} result` }),
  };
}

describe('ToolRegistry', () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    registry = new ToolRegistry();
  });

  it('registers and retrieves tool', () => {
    registry.register(mockTool('test'));
    expect(registry.get('test').name).toBe('test');
  });

  it('throws for unknown tool', () => {
    expect(() => registry.get('nope')).toThrow('not found');
  });

  it('lists all tools', () => {
    registry.register(mockTool('a'));
    registry.register(mockTool('b'));
    expect(registry.list().map(t => t.name)).toEqual(['a', 'b']);
  });

  it('getSchemas returns schemas', () => {
    registry.register(mockTool('test'));
    const schemas = registry.getSchemas();
    expect(schemas).toHaveLength(1);
    expect(schemas[0].name).toBe('test');
    expect(schemas[0].description).toBe('test tool');
  });

  it('execute runs tool and returns result', async () => {
    registry.register(mockTool('test'));
    const result = await registry.execute('test', {}, { workspaceRoot: '/tmp' });
    expect(result.output).toBe('test result');
  });

  it('execute catches errors', async () => {
    registry.register({
      ...mockTool('err'),
      execute: async () => { throw new Error('boom'); },
    });
    const result = await registry.execute('err', {}, { workspaceRoot: '/tmp' });
    expect(result.error).toBe('boom');
  });
});
