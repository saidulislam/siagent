import { describe, it, expect, vi } from 'vitest';
import { SecretStore } from '../../../brain/secrets';

describe('SecretStore', () => {
  function mockSecrets() {
    const store = new Map<string, string>();
    return {
      get: vi.fn((key: string) => Promise.resolve(store.get(key))),
      store: vi.fn((key: string, value: string) => { store.set(key, value); return Promise.resolve(); }),
      delete: vi.fn((key: string) => { store.delete(key); return Promise.resolve(); }),
      onDidChange: vi.fn(),
    };
  }

  it('stores and retrieves API key', async () => {
    const secrets = new SecretStore(mockSecrets() as any);
    await secrets.setApiKey('openai', 'sk-123');
    const key = await secrets.getApiKey('openai');
    expect(key).toBe('sk-123');
  });

  it('returns undefined for missing key', async () => {
    const secrets = new SecretStore(mockSecrets() as any);
    const key = await secrets.getApiKey('openai');
    expect(key).toBeUndefined();
  });

  it('deletes API key', async () => {
    const secrets = new SecretStore(mockSecrets() as any);
    await secrets.setApiKey('openai', 'sk-123');
    await secrets.deleteApiKey('openai');
    const key = await secrets.getApiKey('openai');
    expect(key).toBeUndefined();
  });
});
