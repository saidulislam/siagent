import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CopilotProvider } from '../../../brain/copilot-provider';

// The vscode mock is auto-resolved by vitest alias
vi.mock('vscode', () => ({
  lm: {
    selectChatModels: vi.fn(),
  },
  LanguageModelChatMessage: {
    User: (content: string) => ({ role: 'user', content }),
    Assistant: (content: string) => ({ role: 'assistant', content }),
  },
  CancellationTokenSource: vi.fn().mockImplementation(() => ({ token: {} })),
}));

import * as vscode from 'vscode';

describe('CopilotProvider', () => {
  let provider: CopilotProvider;

  beforeEach(() => {
    provider = new CopilotProvider();
    vi.clearAllMocks();
  });

  it('has correct id and name', () => {
    expect(provider.id).toBe('copilot');
    expect(provider.name).toBe('GitHub Copilot');
  });

  it('throws when no models available', async () => {
    vi.mocked(vscode.lm.selectChatModels).mockResolvedValue([]);
    await expect(provider.chat([{ role: 'user', content: 'hi' }])).rejects.toThrow('No Copilot models');
  });

  it('returns response text from model', async () => {
    const mockResponse = {
      text: (async function* () {
        yield 'Hello';
        yield ' World';
      })(),
    };
    vi.mocked(vscode.lm.selectChatModels).mockResolvedValue([
      { sendRequest: vi.fn().mockResolvedValue(mockResponse) } as any,
    ]);

    const result = await provider.chat([{ role: 'user', content: 'hi' }]);
    expect(result).toBe('Hello World');
  });

  it('dispose does nothing (no-op)', () => {
    expect(() => provider.dispose()).not.toThrow();
  });
});
