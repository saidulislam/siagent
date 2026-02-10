import { ApiProvider, ApiProviderConfig } from './api-provider';

export interface CustomProviderOptions {
  endpoint: string;
  apiKey?: string;
  model?: string;
  timeout?: number;
}

export class CustomProvider extends ApiProvider {
  constructor(options: CustomProviderOptions) {
    const config: ApiProviderConfig = {
      id: 'custom',
      name: `Custom (${options.endpoint})`,
      apiKey: options.apiKey ?? '',
      model: options.model ?? 'default',
      baseUrl: options.endpoint.replace(/\/+$/, ''),
      format: 'openai',
      timeout: options.timeout,
    };
    super(config);
  }
}
