import { describe, it, expect, beforeEach } from 'vitest';
import { ProviderRegistry } from '../../../brain/provider-registry';
import { LLMProvider } from '../../../brain/types';

function mockProvider(id: string, name?: string): LLMProvider {
  return {
    id,
    name: name ?? id,
    chat: async () => 'response',
    dispose: () => {},
  };
}

describe('ProviderRegistry', () => {
  let registry: ProviderRegistry;

  beforeEach(() => {
    registry = new ProviderRegistry();
  });

  it('registers and retrieves a provider', () => {
    registry.register(mockProvider('test'));
    expect(registry.get('test').id).toBe('test');
  });

  it('throws on unknown provider', () => {
    expect(() => registry.get('nope')).toThrow('not found');
  });

  it('first registered becomes active', () => {
    registry.register(mockProvider('first'));
    registry.register(mockProvider('second'));
    expect(registry.getActive().id).toBe('first');
  });

  it('setActive changes active provider', () => {
    registry.register(mockProvider('a'));
    registry.register(mockProvider('b'));
    registry.setActive('b');
    expect(registry.getActive().id).toBe('b');
  });

  it('setActive throws for unregistered', () => {
    expect(() => registry.setActive('nope')).toThrow('not registered');
  });

  it('getActive throws when empty', () => {
    expect(() => registry.getActive()).toThrow('No active');
  });

  it('list returns all providers', () => {
    registry.register(mockProvider('a', 'Alpha'));
    registry.register(mockProvider('b', 'Beta'));
    expect(registry.list()).toEqual([
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
    ]);
  });

  it('dispose clears everything', () => {
    registry.register(mockProvider('a'));
    registry.dispose();
    expect(() => registry.getActive()).toThrow();
    expect(registry.list()).toEqual([]);
  });
});
