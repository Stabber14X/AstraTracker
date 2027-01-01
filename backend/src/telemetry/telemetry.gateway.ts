import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { LifecycleRegistryService } from '../common/lifecycle/lifecycle-registry.service';
import { OrbitalService } from '../orbital/orbital.service';

/**
 * Socket.IO Real-Time Telemetry WebSocket Gateway (`/telemetry`).
 * Implements NestJS WebSocket Lifecycle hooks (`OnGatewayInit`, `OnGatewayConnection`, `OnGatewayDisconnect`).
 * Streams 2-second SGP4 orbital ephemerides, conjunction alerts, space weather alerts,
 * and live RabbitMQ/NestJS architecture telemetry to the Next.js observatory dashboard.
 */
@WebSocketGateway({
  namespace: '/telemetry',
  cors: {
    origin: '*',
  },
})
export class TelemetryGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(TelemetryGateway.name);

  @WebSocketServer()
  server!: Server;

  private connectedClients = 0;

  constructor(
    private readonly lifecycleRegistry: LifecycleRegistryService,
    private readonly orbitalService: OrbitalService,
  ) {}

  afterInit(): void {
    this.lifecycleRegistry.recordHook(
      'OnApplicationBootstrap',
      'TelemetryGateway',
      'Socket.IO WebSocket Gateway initialized on namespace /telemetry',
    );
  }

  handleConnection(client: Socket): void {
    this.connectedClients++;
    this.logger.debug(
      `Client connected: ${client.id} (total=${this.connectedClients})`,
    );
    // Immediately push fresh snapshot to newly connected client
    const snapshot = this.orbitalService.getLiveSnapshot();
    client.emit('orbital:snapshot', snapshot);
  }

  handleDisconnect(client: Socket): void {
    this.connectedClients = Math.max(0, this.connectedClients - 1);
    this.logger.debug(
      `Client disconnected: ${client.id} (total=${this.connectedClients})`,
    );
  }

  @SubscribeMessage('observer:set')
  handleSetObserver(
    client: Socket,
    payload: { lat: number; lon: number; altKm?: number },
  ) {
    const snapshot = this.orbitalService.getLiveSnapshot({
      category: 'all',
      lat: payload.lat,
      lon: payload.lon,
      altKm: payload.altKm ?? 0.5,
    });
    client.emit('orbital:snapshot', snapshot);
    return { ok: true, satellites: snapshot.totalTracked };
  }

  broadcast(event: string, payload: unknown): void {
    if (this.server) {
      this.server.emit(event, payload);
    }
  }

  getConnectedClientCount(): number {
    return this.connectedClients;
  }
}
