import * as vscode from 'vscode';
import { LLMProvider, Message, ChatOptions } from './types';

export class CopilotProvider implements LLMProvider {
  readonly id = 'copilot';
  readonly name = 'GitHub Copilot';

  async chat(messages: Message[], options?: ChatOptions): Promise<string> {
    const models = await vscode.lm.selectChatModels({ family: 'gpt-4o' });
    if (!models.length) {
      throw new Error('No Copilot models available. Make sure GitHub Copilot is installed and active.');
    }

    const chatMessages = messages
      .filter(m => m.role !== 'system' && m.role !== 'tool')
      .map(m =>
        m.role === 'user'
          ? vscode.LanguageModelChatMessage.User(m.content)
          : vscode.LanguageModelChatMessage.Assistant(m.content)
      );

    // Prepend system message as user context if present
    const systemMsg = messages.find(m => m.role === 'system');
    if (systemMsg) {
      chatMessages.unshift(vscode.LanguageModelChatMessage.User(`[System Instructions]\n${systemMsg.content}`));
    }

    const response = await models[0].sendRequest(chatMessages, {}, new vscode.CancellationTokenSource().token);
    let result = '';
    for await (const chunk of response.text) {
      if (options?.signal?.aborted) { break; }
      result += chunk;
    }
    return result;
  }

  async *streamChat(messages: Message[], options?: ChatOptions): AsyncIterable<string> {
    const models = await vscode.lm.selectChatModels({ family: 'gpt-4o' });
    if (!models.length) {
      throw new Error('No Copilot models available.');
    }

    const chatMessages = messages
      .filter(m => m.role !== 'system' && m.role !== 'tool')
      .map(m =>
        m.role === 'user'
          ? vscode.LanguageModelChatMessage.User(m.content)
          : vscode.LanguageModelChatMessage.Assistant(m.content)
      );

    const systemMsg = messages.find(m => m.role === 'system');
    if (systemMsg) {
      chatMessages.unshift(vscode.LanguageModelChatMessage.User(`[System Instructions]\n${systemMsg.content}`));
    }

    const response = await models[0].sendRequest(chatMessages, {}, new vscode.CancellationTokenSource().token);
    for await (const chunk of response.text) {
      if (options?.signal?.aborted) { break; }
      yield chunk;
    }
  }

  dispose(): void {}
}
