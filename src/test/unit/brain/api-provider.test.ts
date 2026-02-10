import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApiProvider, getDefaultConfig } from '../../../brain/api-provider';

describe('ApiProvider', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('getDefaultConfig returns correct defaults', () => {
    expect(getDefaultConfig('openai').format).toBe('openai');
    expect(getDefaultConfig('claude').format).toBe('anthropic');
    expect(getDefaultConfig('perplexity').format).toBe('openai');
    expect(getDefaultConfig('unknown').format).toBe('openai');
  });

  it('sends OpenAI format request', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'hello' } }] }),
    });

    const provider = new ApiProvider({
      id: 'openai', name: 'OpenAI', apiKey: 'sk-test',
      model: 'gpt-4o', baseUrl: 'https://api.openai.com/v1', format: 'openai',
    });

    const result = await provider.chat([{ role: 'user', content: 'hi' }]);
    expect(result).toBe('hello');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('sends Anthropic format request', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: [{ text: 'hello from claude' }] }),
    });

    const provider = new ApiProvider({
      id: 'claude', name: 'Claude', apiKey: 'sk-ant-test',
      model: 'claude-sonnet-4-20250514', baseUrl: 'https://api.anthropic.com/v1', format: 'anthropic',
    });

    const result = await provider.chat([
      { role: 'system', content: 'You are helpful' },
      { role: 'user', content: 'hi' },
    ]);
    expect(result).toBe('hello from claude');
  });

  it('throws on API error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => 'Unauthorized',
    });

    const provider = new ApiProvider({
      id: 'openai', name: 'OpenAI', apiKey: 'bad',
      model: 'gpt-4o', baseUrl: 'https://api.openai.com/v1', format: 'openai',
    });

    await expect(provider.chat([{ role: 'user', content: 'hi' }])).rejects.toThrow('API error 401');
  });

  it('streamChat yields full response', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'streamed' } }] }),
    });

    const provider = new ApiProvider({
      id: 'test', name: 'Test', apiKey: 'k',
      model: 'm', baseUrl: 'http://localhost', format: 'openai',
    });

    const chunks: string[] = [];
    for await (const chunk of provider.streamChat([{ role: 'user', content: 'hi' }])) {
      chunks.push(chunk);
    }
    expect(chunks).toEqual(['streamed']);
  });
});
