import * as vscode from 'vscode';

export class SecretStore {
  constructor(private secrets: vscode.SecretStorage) {}

  async getApiKey(provider: string): Promise<string | undefined> {
    return this.secrets.get(`agentsi.apiKey.${provider}`);
  }

  async setApiKey(provider: string, key: string): Promise<void> {
    await this.secrets.store(`agentsi.apiKey.${provider}`, key);
  }

  async deleteApiKey(provider: string): Promise<void> {
    await this.secrets.delete(`agentsi.apiKey.${provider}`);
  }
}
