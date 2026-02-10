import * as vscode from 'vscode';
import { ToWebview, ToExtension } from './protocol';
import { Agent } from '../agent/agent';

export class ChatPanelProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'agentsi.chatView';
  private webviewView?: vscode.WebviewView;
  private agent?: Agent;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private agentFactory: () => Agent | undefined,
  ) {}

  setAgent(agent: Agent | undefined): void {
    this.agent = agent;
  }

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ): void {
    this.webviewView = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };
    webviewView.webview.html = this.getHtmlContent(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((msg: ToExtension) => {
      this.handleMessage(msg);
    });
  }

  postMessage(msg: ToWebview): void {
    this.webviewView?.webview.postMessage(msg);
  }

  private async handleMessage(msg: ToExtension): Promise<void> {
    switch (msg.type) {
      case 'sendMessage': {
        this.postMessage({ type: 'addMessage', role: 'user', content: msg.text });
        const agent = this.agent ?? this.agentFactory();
        if (!agent) {
          this.postMessage({ type: 'error', message: 'Agent not initialized. Please configure a provider.' });
          return;
        }
        this.agent = agent;

        // Wire up agent events to webview
        agent.on((event) => {
          switch (event.type) {
            case 'response':
              this.postMessage({ type: 'addMessage', role: 'assistant', content: event.text });
              break;
            case 'toolCall':
              this.postMessage({ type: 'toolExecution', tool: event.name, status: 'start' });
              break;
            case 'toolResult':
              this.postMessage({ type: 'toolExecution', tool: event.name, status: 'done', result: event.output });
              break;
            case 'error':
              this.postMessage({ type: 'error', message: event.message });
              break;
          }
        });

        await agent.run(msg.text);
        break;
      }
      case 'stopAgent':
        this.agent?.stop();
        break;
      case 'clearHistory':
        this.agent?.clearHistory();
        break;
    }
  }

  private getHtmlContent(_webview: vscode.Webview): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: var(--vscode-font-family, system-ui);
    font-size: var(--vscode-font-size, 13px);
    color: var(--vscode-foreground);
    background: var(--vscode-sideBar-background, var(--vscode-editor-background));
    display: flex;
    flex-direction: column;
    height: 100vh;
  }
  #messages {
    flex: 1;
    overflow-y: auto;
    padding: 12px;
  }
  .message {
    margin-bottom: 12px;
    padding: 8px 12px;
    border-radius: 8px;
    max-width: 95%;
    line-height: 1.5;
    white-space: pre-wrap;
    word-wrap: break-word;
  }
  .message.user {
    background: var(--vscode-button-background, #0078d4);
    color: var(--vscode-button-foreground, #fff);
    align-self: flex-end;
    margin-left: auto;
  }
  .message.assistant {
    background: var(--vscode-input-background, #1e1e1e);
    border: 1px solid var(--vscode-input-border, #333);
  }
  .message.tool {
    background: var(--vscode-textBlockQuote-background, #2a2a2a);
    border-left: 3px solid var(--vscode-textLink-foreground, #3794ff);
    font-size: 0.9em;
    opacity: 0.9;
  }
  .message.error {
    background: var(--vscode-inputValidation-errorBackground, #5a1d1d);
    border: 1px solid var(--vscode-inputValidation-errorBorder, #be1100);
  }
  .tool-label {
    font-weight: bold;
    font-size: 0.85em;
    margin-bottom: 4px;
    color: var(--vscode-textLink-foreground, #3794ff);
  }
  #input-area {
    display: flex;
    padding: 8px 12px;
    gap: 8px;
    border-top: 1px solid var(--vscode-input-border, #333);
  }
  #input {
    flex: 1;
    padding: 8px;
    border: 1px solid var(--vscode-input-border, #333);
    background: var(--vscode-input-background, #1e1e1e);
    color: var(--vscode-input-foreground, #ccc);
    border-radius: 4px;
    font-family: inherit;
    font-size: inherit;
    resize: none;
    min-height: 36px;
    max-height: 120px;
  }
  #input:focus { outline: 1px solid var(--vscode-focusBorder, #007fd4); }
  button {
    padding: 8px 16px;
    background: var(--vscode-button-background, #0078d4);
    color: var(--vscode-button-foreground, #fff);
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: inherit;
  }
  button:hover { background: var(--vscode-button-hoverBackground, #026ec1); }
  #stop-btn { background: var(--vscode-errorForeground, #f44); display: none; }
  .welcome { text-align: center; padding: 40px 20px; opacity: 0.7; }
  .welcome h2 { margin-bottom: 8px; }
</style>
</head>
<body>
  <div id="messages">
    <div class="welcome">
      <h2>🤖 AgentSI</h2>
      <p>Ask me anything. I can read/write files and run commands.</p>
    </div>
  </div>
  <div id="input-area">
    <textarea id="input" rows="1" placeholder="Ask AgentSI..."></textarea>
    <button id="send-btn">Send</button>
    <button id="stop-btn">Stop</button>
  </div>
<script>
  const vscode = acquireVsCodeApi();
  const messages = document.getElementById('messages');
  const input = document.getElementById('input');
  const sendBtn = document.getElementById('send-btn');
  const stopBtn = document.getElementById('stop-btn');
  let welcomed = true;

  function addMessage(role, content) {
    if (welcomed) { messages.innerHTML = ''; welcomed = false; }
    const div = document.createElement('div');
    div.className = 'message ' + role;
    div.textContent = content;
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
  }

  function addToolMsg(tool, status, result) {
    if (welcomed) { messages.innerHTML = ''; welcomed = false; }
    const div = document.createElement('div');
    div.className = 'message tool';
    const label = document.createElement('div');
    label.className = 'tool-label';
    label.textContent = status === 'start' ? '⚙️ Running: ' + tool + '...' : '✅ ' + tool;
    div.appendChild(label);
    if (result) {
      const pre = document.createElement('pre');
      pre.textContent = result.slice(0, 2000);
      div.appendChild(pre);
    }
    messages.appendChild(div);
    messages.scrollTop = messages.scrollHeight;
  }

  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
  stopBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'stopAgent' });
    stopBtn.style.display = 'none';
    sendBtn.style.display = '';
  });

  function send() {
    const text = input.value.trim();
    if (!text) return;
    vscode.postMessage({ type: 'sendMessage', text });
    input.value = '';
    sendBtn.style.display = 'none';
    stopBtn.style.display = '';
  }

  window.addEventListener('message', (e) => {
    const msg = e.data;
    switch (msg.type) {
      case 'addMessage':
        addMessage(msg.role, msg.content);
        if (msg.role === 'assistant') { stopBtn.style.display = 'none'; sendBtn.style.display = ''; }
        break;
      case 'toolExecution':
        addToolMsg(msg.tool, msg.status, msg.result);
        break;
      case 'error':
        addMessage('error', '❌ ' + msg.message);
        stopBtn.style.display = 'none';
        sendBtn.style.display = '';
        break;
    }
  });
</script>
</body>
</html>`;
  }
}
