export interface MemoryStore {
  read(path: string): Promise<string | null>;
  write(path: string, content: string): Promise<void>;
  list(directory?: string): Promise<string[]>;
  getContext(): Promise<string>;
}
