import * as vscode from 'vscode';
import { ProviderRegistry } from './brain/provider-registry';
import { CopilotProvider } from './brain/copilot-provider';
import { ApiProvider, getDefaultConfig } from './brain/api-provider';
import { CustomProvider } from './brain/custom-provider';
import { SecretStore } from './brain/secrets';
import { WorkspaceMemory } from './memory/workspace-memory';
import { ToolRegistry } from './tools/tool-registry';
import { readFileTool, writeFileTool, editFileTool } from './tools/file-tool';
import { terminalTool } from './tools/terminal-tool';
import { searchTool } from './tools/search-tool';
import { Agent } from './agent/agent';
import { ChatPanelProvider } from './ui/chat-panel';

let statusBarItem: vscode.StatusBarItem;

export function activate(context: vscode.ExtensionContext) {
  const secrets = new SecretStore(context.secrets);
  const providerRegistry = new ProviderRegistry();
  let currentAgent: Agent | undefined;

  // Register built-in providers
  providerRegistry.register(new CopilotProvider());

  // Status bar
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.text = '$(hubot) AgentSI';
  statusBarItem.tooltip = 'AgentSI — Click to open';
  statusBarItem.command = 'agentsi.start';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Tool registry
  const toolRegistry = new ToolRegistry();
  toolRegistry.register(readFileTool);
  toolRegistry.register(writeFileTool);
  toolRegistry.register(editFileTool);
  toolRegistry.register(terminalTool);
  toolRegistry.register(searchTool);

  // Memory
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? '';
  const memory = new WorkspaceMemory(workspaceRoot);

  function createAgent(): Agent | undefined {
    try {
      const config = vscode.workspace.getConfiguration('agentsi');
      const maxIterations = config.get<number>('maxIterations', 25);
      const autoApprove = config.get<string>('autoApprove', 'reads') as 'none' | 'reads' | 'all';

      const agent = new Agent(providerRegistry.getActive(), toolRegistry, memory, {
        maxIterations,
        autoApprove,
      });

      agent.on((event) => {
        if (event.type === 'thinking') {
          statusBarItem.text = '$(loading~spin) AgentSI: Thinking...';
        } else if (event.type === 'complete') {
          statusBarItem.text = '$(hubot) AgentSI';
        } else if (event.type === 'error') {
          statusBarItem.text = '$(error) AgentSI: Error';
        }
      });

      return agent;
    } catch (err) {
      vscode.window.showErrorMessage(`AgentSI: ${err instanceof Error ? err.message : String(err)}`);
      return undefined;
    }
  }

  // Chat panel
  const chatProvider = new ChatPanelProvider(context.extensionUri, createAgent);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ChatPanelProvider.viewType, chatProvider)
  );

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('agentsi.start', async () => {
      // Initialize memory on first start
      if (workspaceRoot) {
        await memory.initialize();
      }
      vscode.commands.executeCommand('agentsi.chatView.focus');
      vscode.window.showInformationMessage('AgentSI: Agent ready');
    }),

    vscode.commands.registerCommand('agentsi.stop', () => {
      currentAgent?.stop();
      statusBarItem.text = '$(hubot) AgentSI';
      vscode.window.showInformationMessage('AgentSI: Agent stopped');
    }),

    vscode.commands.registerCommand('agentsi.clearHistory', () => {
      currentAgent?.clearHistory();
      vscode.window.showInformationMessage('AgentSI: History cleared');
    }),

    vscode.commands.registerCommand('agentsi.setApiKey', async () => {
      const provider = await vscode.window.showQuickPick(
        ['openai', 'claude', 'perplexity', 'gemini', 'custom'],
        { placeHolder: 'Select provider' }
      );
      if (!provider) { return; }

      const key = await vscode.window.showInputBox({
        prompt: `Enter API key for ${provider}`,
        password: true,
      });
      if (!key) { return; }

      await secrets.setApiKey(provider, key);

      // Register/update provider
      const defaults = getDefaultConfig(provider);
      const config = vscode.workspace.getConfiguration('agentsi');
      const model = config.get<string>('model', '') || defaults.model;

      if (provider === 'custom') {
        const endpoint = config.get<string>('customEndpoint', '');
        if (endpoint) {
          providerRegistry.register(new CustomProvider({ endpoint, apiKey: key, model }));
        }
      } else {
        providerRegistry.register(new ApiProvider({
          id: provider,
          name: provider.charAt(0).toUpperCase() + provider.slice(1),
          apiKey: key,
          model,
          baseUrl: defaults.baseUrl,
          format: defaults.format,
        }));
      }

      providerRegistry.setActive(provider);
      statusBarItem.text = `$(hubot) AgentSI [${provider}]`;
      vscode.window.showInformationMessage(`AgentSI: ${provider} provider configured`);
    }),
  );

  // Auto-configure provider from settings on activation
  void (async () => {
    const config = vscode.workspace.getConfiguration('agentsi');
    const providerId = config.get<string>('provider', 'copilot');
    if (providerId !== 'copilot') {
      const key = await secrets.getApiKey(providerId);
      if (key) {
        const defaults = getDefaultConfig(providerId);
        const model = config.get<string>('model', '') || defaults.model;
        if (providerId === 'custom') {
          const endpoint = config.get<string>('customEndpoint', '');
          if (endpoint) {
            providerRegistry.register(new CustomProvider({ endpoint, apiKey: key, model }));
          }
        } else {
          providerRegistry.register(new ApiProvider({
            id: providerId,
            name: providerId.charAt(0).toUpperCase() + providerId.slice(1),
            apiKey: key,
            model,
            baseUrl: defaults.baseUrl,
            format: defaults.format,
          }));
        }
        providerRegistry.setActive(providerId);
        statusBarItem.text = `$(hubot) AgentSI [${providerId}]`;
      }
    }
  })();
}

export function deactivate() {
  statusBarItem?.dispose();
}
