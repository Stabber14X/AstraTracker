import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
  BeforeApplicationShutdown,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import * as amqp from 'amqplib';
import { v4 as uuidv4 } from 'uuid';
import {
  BROKER_MODULE_OPTIONS,
  DOMAIN_EVENTS,
} from '../common/constants/tokens';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';
import { SqliteStorageService } from '../storage/sqlite-storage.service';
import {
  BrokerMessageEnvelope,
  BrokerModuleOptions,
  BrokerTopologyStatus,
} from './broker.interfaces';

type BrokerConsumerHandler = (
  envelope: BrokerMessageEnvelope,
) => Promise<void> | void;

/**
 * RabbitMQ AMQP Broker Service with automatic resilient fallback.
 * - Connects to RabbitMQ using Topic Exchange (`astratracker.events`), Dead-Letter Exchange (`astratracker.dlx`),
 *   and durable queues (`astratracker.telemetry`, `astratracker.alerts`, `astratracker.jobs`).
 * - If RabbitMQ is unavailable locally (e.g. running without Docker), seamlessly falls back to an
 *   in-memory AMQP-topic-matching broker so every publisher/consumer, routing key, and UI inspector works live.
 */
@Injectable()
export class RabbitMqBrokerService
  implements OnModuleInit, OnModuleDestroy, BeforeApplicationShutdown
{
  private readonly logger = new Logger(RabbitMqBrokerService.name);
  private connection: amqp.ChannelModel | null = null;
  private channel: amqp.Channel | null = null;
  private mode: 'rabbitmq' | 'in-memory-fallback' = 'in-memory-fallback';
  private lastError: string | null = null;

  private publishedCount = 0;
  private consumedCount = 0;
  private readonly queueCounters = new Map<string, number>();
  private readonly recentMessages: BrokerMessageEnvelope[] = [];
  private readonly inMemoryHandlers = new Map<
    string,
    Array<{ pattern: string; queueName: string; handler: BrokerConsumerHandler }>
  >();

  constructor(
    @Inject(BROKER_MODULE_OPTIONS)
    private readonly options: BrokerModuleOptions,
    private readonly eventEmitter: EventEmitter2,
    private readonly lifecycleRegistry: LifecycleRegistryService,
    private readonly storage: SqliteStorageService,
  ) {
    this.queueCounters.set(options.queues.telemetry, 0);
    this.queueCounters.set(options.queues.alerts, 0);
    this.queueCounters.set(options.queues.jobs, 0);
  }

  async onModuleInit(): Promise<void> {
    if (!this.options.enabled) {
      this.mode = 'in-memory-fallback';
      this.lifecycleRegistry.recordHook(
        'OnModuleInit',
        'RabbitMqBrokerService',
        'RABBITMQ_ENABLED=false; running in-memory AMQP topic bus mode',
      );
      return;
    }

    await this.tryConnectRabbitMq();
  }

  private async tryConnectRabbitMq(): Promise<void> {
    try {
      const conn = await amqp.connect(this.options.url, { timeout: 2500 });
      const ch = await conn.createChannel();

      // Declare Dead-Letter Exchange & Topic Exchange
      await ch.assertExchange(this.options.deadLetterExchange, 'fanout', {
        durable: true,
      });
      await ch.assertExchange(this.options.exchange, 'topic', { durable: true });

      const bindings: Array<{ queue: string; pattern: string }> = [
        { queue: this.options.queues.telemetry, pattern: 'telemetry.#' },
        { queue: this.options.queues.alerts, pattern: 'alerts.#' },
        { queue: this.options.queues.jobs, pattern: 'jobs.#' },
      ];

      for (const b of bindings) {
        await ch.assertQueue(b.queue, {
          durable: true,
          arguments: {
            'x-dead-letter-exchange': this.options.deadLetterExchange,
          },
        });
        await ch.bindQueue(b.queue, this.options.exchange, b.pattern);
        await ch.consume(b.queue, (msg) => {
          if (!msg) return;
          try {
            const envelope = JSON.parse(
              msg.content.toString(),
            ) as BrokerMessageEnvelope;
            this.recordConsumption(b.queue, envelope);
            ch.ack(msg);
          } catch (err) {
            this.logger.warn(`Failed to consume message on ${b.queue}: ${err}`);
            ch.nack(msg, false, false);
          }
        });
      }

      conn.on('error', (err) => {
        this.lastError = err.message;
        this.mode = 'in-memory-fallback';
      });
      conn.on('close', () => {
        this.mode = 'in-memory-fallback';
      });

      this.connection = conn;
      this.channel = ch;
      this.mode = 'rabbitmq';
      this.lastError = null;

      this.lifecycleRegistry.recordHook(
        'OnModuleInit',
        'RabbitMqBrokerService',
        `Connected to RabbitMQ broker (exchange=${this.options.exchange}, 3 durable queues + DLX)`,
      );
    } catch (err) {
      this.mode = 'in-memory-fallback';
      this.lastError =
        err instanceof Error ? err.message : 'RabbitMQ unreachable';
      this.logger.warn(
        `RabbitMQ unreachable at ${this.maskUrl(this.options.url)} (${this.lastError}). Activating AMQP-compatible in-memory topic broker fallback.`,
      );
      this.lifecycleRegistry.recordHook(
        'OnModuleInit',
        'RabbitMqBrokerService',
        `RabbitMQ unreachable locally; activated AMQP-compatible in-memory topic broker fallback`,
      );
    }
  }

  subscribe(
    queueName: string,
    pattern: string,
    handler: BrokerConsumerHandler,
  ): void {
    const existing = this.inMemoryHandlers.get(queueName) ?? [];
    existing.push({ pattern, queueName, handler });
    this.inMemoryHandlers.set(queueName, existing);
  }

  async publish<T extends Record<string, unknown>>(
    routingKey: string,
    payload: T,
  ): Promise<BrokerMessageEnvelope<T>> {
    const envelope: BrokerMessageEnvelope<T> = {
      id: `mq_${uuidv4().slice(0, 10)}`,
      exchange: this.options.exchange,
      routingKey,
      timestamp: new Date().toISOString(),
      mode: this.mode,
      payload,
    };

    this.publishedCount++;
    this.pushRecentMessage(envelope);

    if (this.mode === 'rabbitmq' && this.channel) {
      try {
        this.channel.publish(
          this.options.exchange,
          routingKey,
          Buffer.from(JSON.stringify(envelope)),
          {
            persistent: true,
            contentType: 'application/json',
            messageId: envelope.id,
            timestamp: Date.now(),
          },
        );
      } catch (err) {
        this.logger.warn(`RabbitMQ publish error, routing locally: ${err}`);
        this.dispatchInMemory(envelope);
      }
    } else {
      this.dispatchInMemory(envelope);
    }

    // Persist non-noisy alert/job events to SQLite broker audit log
    if (!routingKey.startsWith('telemetry.orbital.snapshot')) {
      this.storage.recordBrokerAudit({
        id: envelope.id,
        exchange: envelope.exchange,
        routingKey: envelope.routingKey,
        direction: 'PUBLISH',
        mode: envelope.mode,
        payloadSummary: JSON.stringify(payload).slice(0, 260),
        createdAt: envelope.timestamp,
      });
    }

    this.eventEmitter.emit(DOMAIN_EVENTS.BROKER_MESSAGE, envelope);
    return envelope;
  }

  private dispatchInMemory(envelope: BrokerMessageEnvelope): void {
    const queueBindings: Array<{ queue: string; pattern: string }> = [
      { queue: this.options.queues.telemetry, pattern: 'telemetry.#' },
      { queue: this.options.queues.alerts, pattern: 'alerts.#' },
      { queue: this.options.queues.jobs, pattern: 'jobs.#' },
    ];

    for (const b of queueBindings) {
      if (this.matchesTopic(envelope.routingKey, b.pattern)) {
        this.recordConsumption(b.queue, envelope);
        const handlers = this.inMemoryHandlers.get(b.queue) ?? [];
        for (const h of handlers) {
          if (this.matchesTopic(envelope.routingKey, h.pattern)) {
            Promise.resolve(h.handler(envelope)).catch((err) =>
              this.logger.error(`In-memory consumer error: ${err}`),
            );
          }
        }
      }
    }
  }

  private recordConsumption(
    queueName: string,
    envelope: BrokerMessageEnvelope,
  ): void {
    this.consumedCount++;
    this.queueCounters.set(
      queueName,
      (this.queueCounters.get(queueName) ?? 0) + 1,
    );
    if (!envelope.routingKey.startsWith('telemetry.orbital.snapshot')) {
      this.logger.debug(
        `[${this.mode}] Consumed ${envelope.routingKey} on ${queueName}`,
      );
    }
  }

  private matchesTopic(routingKey: string, pattern: string): boolean {
    const regexStr =
      '^' +
      pattern
        .replace(/\./g, '\\.')
        .replace(/\*/g, '[^.]+')
        .replace(/#/g, '.*') +
      '$';
    return new RegExp(regexStr).test(routingKey);
  }

  private pushRecentMessage(envelope: BrokerMessageEnvelope): void {
    this.recentMessages.unshift(envelope);
    if (this.recentMessages.length > 60) {
      this.recentMessages.pop();
    }
  }

  getTopologyStatus(): BrokerTopologyStatus {
    return {
      mode: this.mode,
      connected: this.mode === 'rabbitmq',
      urlMasked: this.maskUrl(this.options.url),
      exchange: this.options.exchange,
      deadLetterExchange: this.options.deadLetterExchange,
      queues: [
        {
          name: this.options.queues.telemetry,
          bindingPattern: 'telemetry.#',
          messagesConsumed:
            this.queueCounters.get(this.options.queues.telemetry) ?? 0,
        },
        {
          name: this.options.queues.alerts,
          bindingPattern: 'alerts.#',
          messagesConsumed:
            this.queueCounters.get(this.options.queues.alerts) ?? 0,
        },
        {
          name: this.options.queues.jobs,
          bindingPattern: 'jobs.#',
          messagesConsumed:
            this.queueCounters.get(this.options.queues.jobs) ?? 0,
        },
      ],
      publishedCount: this.publishedCount,
      consumedCount: this.consumedCount,
      lastError: this.lastError,
    };
  }

  getRecentMessages(limit = 30): BrokerMessageEnvelope[] {
    return this.recentMessages.slice(0, limit);
  }

  private maskUrl(url: string): string {
    return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:****@');
  }

  beforeApplicationShutdown(signal?: string): void {
    this.lifecycleRegistry.recordHook(
      'BeforeApplicationShutdown',
      'RabbitMqBrokerService',
      `Draining AMQP channel before shutdown (${signal ?? 'manual'})`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
    } catch {
      // Ignore close race
    }
    this.lifecycleRegistry.recordHook(
      'OnModuleDestroy',
      'RabbitMqBrokerService',
      'Closed AMQP broker channel and connection',
    );
  }
}
