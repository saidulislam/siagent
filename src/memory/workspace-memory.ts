import * as vscode from 'vscode';
import * as path from 'path';
import { MemoryStore } from './types';

export class WorkspaceMemory implements MemoryStore {
  private basePath: string;

  constructor(workspaceRoot: string) {
    this.basePath = path.join(workspaceRoot, '.agentsi');
  }

  private fullPath(relativePath: string): vscode.Uri {
    return vscode.Uri.file(path.join(this.basePath, relativePath));
  }

  async ensureDirectory(dir?: string): Promise<void> {
    const target = dir ? vscode.Uri.file(path.join(this.basePath, dir)) : vscode.Uri.file(this.basePath);
    try {
      await vscode.workspace.fs.createDirectory(target);
    } catch {
      // directory may already exist
    }
  }

  async read(relativePath: string): Promise<string | null> {
    try {
      const data = await vscode.workspace.fs.readFile(this.fullPath(relativePath));
      return Buffer.from(data).toString('utf-8');
    } catch {
      return null;
    }
  }

  async write(relativePath: string, content: string): Promise<void> {
    const uri = this.fullPath(relativePath);
    const dir = path.dirname(uri.fsPath);
    await this.ensureDirectory(path.relative(this.basePath, dir));
    await vscode.workspace.fs.writeFile(uri, Buffer.from(content, 'utf-8'));
  }

  async list(directory?: string): Promise<string[]> {
    const target = directory
      ? vscode.Uri.file(path.join(this.basePath, directory))
      : vscode.Uri.file(this.basePath);
    try {
      const entries = await vscode.workspace.fs.readDirectory(target);
      return entries.map(([name]) => name);
    } catch {
      return [];
    }
  }

  async getContext(): Promise<string> {
    const parts: string[] = [];

    const memory = await this.read('memory.md');
    if (memory) {
      parts.push('## Long-term Memory\n' + memory);
    }

    // Load recent history
    const today = new Date().toISOString().slice(0, 10);
    const todayHistory = await this.read(`history/${today}.md`);
    if (todayHistory) {
      parts.push('## Today\'s History\n' + todayHistory);
    }

    const plan = await this.read('plans/current.md');
    if (plan) {
      parts.push('## Current Plan\n' + plan);
    }

    return parts.join('\n\n');
  }

  async appendHistory(role: string, content: string): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    const historyPath = `history/${today}.md`;
    const existing = await this.read(historyPath) ?? '';
    const timestamp = new Date().toISOString().slice(11, 19);
    const entry = `\n### [${timestamp}] ${role}\n${content}\n`;
    await this.write(historyPath, existing + entry);
  }

  async initialize(): Promise<void> {
    await this.ensureDirectory();
    await this.ensureDirectory('history');
    await this.ensureDirectory('plans');

    const memory = await this.read('memory.md');
    if (memory === null) {
      await this.write('memory.md', '# AgentSI Memory\n\nLong-term memory will be stored here.\n');
    }
  }
}
