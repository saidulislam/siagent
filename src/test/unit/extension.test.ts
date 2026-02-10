import { describe, it, expect, vi } from 'vitest';

vi.mock('vscode', () => ({
  window: {
    showInformationMessage: vi.fn(),
    showErrorMessage: vi.fn(),
    showInputBox: vi.fn(),
    showQuickPick: vi.fn(),
    createStatusBarItem: () => ({
      show: () => {},
      dispose: () => {},
      text: '',
      tooltip: '',
      command: '',
    }),
    registerWebviewViewProvider: () => ({ dispose: () => {} }),
  },
  commands: {
    registerCommand: (_cmd: string, _cb: (...args: unknown[]) => unknown) => ({ dispose: () => {} }),
    executeCommand: () => Promise.resolve(),
  },
  workspace: {
    getConfiguration: () => ({
      get: (_key: string, def?: unknown) => def,
    }),
    workspaceFolders: [{ uri: { fsPath: '/mock/workspace' } }],
    fs: {
      readFile: vi.fn(),
      writeFile: vi.fn(),
      createDirectory: vi.fn(),
      readDirectory: vi.fn(() => Promise.resolve([])),
    },
  },
  Uri: {
    file: (p: string) => ({ fsPath: p, scheme: 'file', path: p }),
  },
  StatusBarAlignment: { Right: 2, Left: 1 },
  lm: { selectChatModels: vi.fn(() => Promise.resolve([])) },
  LanguageModelChatMessage: {
    User: (c: string) => ({ role: 'user', content: c }),
    Assistant: (c: string) => ({ role: 'assistant', content: c }),
  },
  CancellationTokenSource: vi.fn(() => ({ token: {} })),
}));

import { activate, deactivate } from '../../extension';

describe('Extension', () => {
  it('should export activate function', () => {
    expect(typeof activate).toBe('function');
  });

  it('should export deactivate function', () => {
    expect(typeof deactivate).toBe('function');
  });

  it('should register commands on activation', () => {
    const subscriptions: { dispose: () => void }[] = [];
    const mockContext = {
      subscriptions,
      extensionUri: { fsPath: '/mock' },
      secrets: {
        store: vi.fn().mockResolvedValue(undefined),
        get: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn().mockResolvedValue(undefined),
      },
    } as any;

    activate(mockContext);
    expect(subscriptions.length).toBeGreaterThan(0);
  });
});
