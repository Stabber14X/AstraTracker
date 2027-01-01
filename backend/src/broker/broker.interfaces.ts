export interface BrokerModuleOptions {
  enabled: boolean;
  url: string;
  exchange: string;
  deadLetterExchange: string;
  queues: {
    telemetry: string;
    alerts: string;
    jobs: string;
  };
}

export interface BrokerMessageEnvelope<T = Record<string, unknown>> {
  id: string;
  exchange: string;
  routingKey: string;
  timestamp: string;
  mode: 'rabbitmq' | 'in-memory-fallback';
  payload: T;
}

export interface BrokerTopologyStatus {
  mode: 'rabbitmq' | 'in-memory-fallback';
  connected: boolean;
  urlMasked: string;
  exchange: string;
  deadLetterExchange: string;
  queues: Array<{
    name: string;
    bindingPattern: string;
    messagesConsumed: number;
  }>;
  publishedCount: number;
  consumedCount: number;
  lastError: string | null;
}
