// Extension → Webview
export type ToWebview =
  | { type: 'addMessage'; role: 'user' | 'assistant'; content: string }
  | { type: 'streamChunk'; text: string }
  | { type: 'toolExecution'; tool: string; status: 'start' | 'done'; result?: string }
  | { type: 'status'; provider: string; model: string }
  | { type: 'error'; message: string };

// Webview → Extension
export type ToExtension =
  | { type: 'sendMessage'; text: string }
  | { type: 'stopAgent' }
  | { type: 'clearHistory' }
  | { type: 'changeProvider'; provider: string };
