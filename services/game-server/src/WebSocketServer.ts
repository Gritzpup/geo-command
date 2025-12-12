import { Server as HTTPServer } from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import Redis from 'ioredis';
import { v4 as uuid } from 'uuid';
import {
  WSMessage,
  MessageTypes,
  WelcomePayload,
  WorldStateUpdatePayload,
  EventOccurredPayload,
  ConflictStartedPayload,
  BattleListPayload,
  ErrorPayload,
  JoinLobbyPayload,
  RequestWorldStatePayload,
  WorldState,
  WorldEvent,
  Conflict,
  Battle,
} from '@geo-command/shared';

interface PlayerConnection {
  id: string;
  name: string;
  socket: WebSocket;
  currentBattleId: string | null;
  joinedAt: Date;
}

export class GameWebSocketServer {
  private wss: WebSocketServer;
  private redis: Redis;
  private logger: any;
  private players: Map<string, PlayerConnection> = new Map();
  private battles: Map<string, Battle> = new Map();

  constructor(server: HTTPServer, redis: Redis, logger: any) {
    this.redis = redis;
    this.logger = logger;
    this.wss = new WebSocketServer({ server });

    this.wss.on('connection', (socket) => this.handleConnection(socket));
  }

  /**
   * Handle new WebSocket connection
   */
  private handleConnection(socket: WebSocket): void {
    const playerId = uuid();
    this.logger.info(`New connection: ${playerId}`);

    // Handle messages
    socket.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString()) as WSMessage;
        this.handleMessage(playerId, message);
      } catch (error) {
        this.logger.error(`Failed to parse message from ${playerId}: ${error}`);
        this.sendError(socket, 'PARSE_ERROR', 'Invalid message format');
      }
    });

    // Handle disconnect
    socket.on('close', () => {
      this.handleDisconnect(playerId);
    });

    // Handle errors
    socket.on('error', (error) => {
      this.logger.error(`Socket error for ${playerId}: ${error}`);
    });

    // Send welcome message
    this.send(socket, MessageTypes.WELCOME, {
      playerId,
      serverVersion: '0.1.0',
      worldTime: new Date(),
    } as WelcomePayload);
  }

  /**
   * Handle incoming message from player
   */
  private async handleMessage(playerId: string, message: WSMessage): Promise<void> {
    this.logger.debug(`Message from ${playerId}: ${message.type}`);

    switch (message.type) {
      case MessageTypes.JOIN_LOBBY:
        await this.handleJoinLobby(playerId, message.payload as JoinLobbyPayload);
        break;

      case MessageTypes.REQUEST_WORLD_STATE:
        await this.handleRequestWorldState(playerId, message.payload as RequestWorldStatePayload);
        break;

      case MessageTypes.REQUEST_BATTLE_LIST:
        await this.handleRequestBattleList(playerId);
        break;

      case MessageTypes.JOIN_BATTLE:
        // TODO: Implement battle joining
        this.logger.info(`${playerId} wants to join battle`);
        break;

      case MessageTypes.LEAVE_BATTLE:
        // TODO: Implement battle leaving
        this.logger.info(`${playerId} wants to leave battle`);
        break;

      case MessageTypes.UNIT_COMMAND:
        // TODO: Implement unit commands
        this.logger.info(`${playerId} sent unit command`);
        break;

      case MessageTypes.PING:
        this.sendToPlayer(playerId, MessageTypes.PONG, { timestamp: Date.now() });
        break;

      default:
        this.logger.warn(`Unknown message type: ${message.type}`);
    }
  }

  /**
   * Handle player joining lobby
   */
  private async handleJoinLobby(playerId: string, payload: JoinLobbyPayload): Promise<void> {
    const player = this.players.get(playerId);
    const socket = this.findSocketByPlayerId(playerId);

    if (!socket) {
      this.logger.warn(`No socket found for player ${playerId}`);
      return;
    }

    // Create or update player connection
    const connection: PlayerConnection = {
      id: playerId,
      name: payload.playerName || `Player_${playerId.substring(0, 8)}`,
      socket,
      currentBattleId: null,
      joinedAt: new Date(),
    };

    this.players.set(playerId, connection);
    this.logger.info(`Player joined lobby: ${connection.name} (${playerId})`);

    // Send current world state
    await this.handleRequestWorldState(playerId, { fullState: true });
  }

  /**
   * Handle world state request
   */
  private async handleRequestWorldState(playerId: string, payload: RequestWorldStatePayload): Promise<void> {
    try {
      const stateJson = await this.redis.get('geo:world:state');
      if (stateJson) {
        const state = JSON.parse(stateJson) as WorldState;
        this.sendToPlayer(playerId, MessageTypes.WORLD_STATE_UPDATE, {
          state,
          isDelta: !payload.fullState,
        } as WorldStateUpdatePayload);
      }
    } catch (error) {
      this.logger.error(`Failed to get world state for ${playerId}: ${error}`);
    }
  }

  /**
   * Handle battle list request
   */
  private async handleRequestBattleList(playerId: string): Promise<void> {
    const battles = Array.from(this.battles.values());
    this.sendToPlayer(playerId, MessageTypes.BATTLE_LIST, {
      battles,
    } as BattleListPayload);
  }

  /**
   * Handle player disconnect
   */
  private handleDisconnect(playerId: string): void {
    const player = this.players.get(playerId);
    if (player) {
      this.logger.info(`Player disconnected: ${player.name} (${playerId})`);
      this.players.delete(playerId);
    }
  }

  /**
   * Find socket by temporary ID (before lobby join)
   */
  private findSocketByPlayerId(playerId: string): WebSocket | undefined {
    // Check existing players first
    const player = this.players.get(playerId);
    if (player) return player.socket;

    // Look through all connected sockets
    for (const client of this.wss.clients) {
      // In a real implementation, we'd track socket -> playerId mapping
      // For now, return the first available unassigned socket
      if (client.readyState === WebSocket.OPEN) {
        return client;
      }
    }
    return undefined;
  }

  /**
   * Send message to specific player
   */
  private sendToPlayer<T>(playerId: string, type: string, payload: T): void {
    const player = this.players.get(playerId);
    if (player && player.socket.readyState === WebSocket.OPEN) {
      this.send(player.socket, type, payload);
    }
  }

  /**
   * Send message to socket
   */
  private send<T>(socket: WebSocket, type: string, payload: T): void {
    const message: WSMessage<T> = {
      type,
      payload,
      timestamp: Date.now(),
    };
    socket.send(JSON.stringify(message));
  }

  /**
   * Send error to socket
   */
  private sendError(socket: WebSocket, code: string, message: string): void {
    this.send(socket, MessageTypes.ERROR, { code, message } as ErrorPayload);
  }

  /**
   * Broadcast message to all connected players
   */
  broadcast<T>(type: string, payload: T): void {
    const message: WSMessage<T> = {
      type,
      payload,
      timestamp: Date.now(),
    };
    const data = JSON.stringify(message);

    for (const player of this.players.values()) {
      if (player.socket.readyState === WebSocket.OPEN) {
        player.socket.send(data);
      }
    }
  }

  /**
   * Broadcast from Redis channel
   */
  broadcastFromChannel(channel: string, data: any): void {
    switch (channel) {
      case 'geo:world:update':
        // Delta update - just key metrics
        this.broadcast(MessageTypes.WORLD_STATE_UPDATE, {
          state: data,
          isDelta: true,
        });
        break;

      case 'geo:events:new':
        this.broadcast(MessageTypes.EVENT_OCCURRED, {
          event: data as WorldEvent,
        } as EventOccurredPayload);
        break;

      case 'geo:conflict:started':
        this.broadcast(MessageTypes.CONFLICT_STARTED, {
          conflict: data as Conflict,
        } as ConflictStartedPayload);
        break;

      case 'geo:battle:spawn':
        this.logger.info(`Battle spawn request: ${JSON.stringify(data)}`);
        // TODO: Create battle instance
        break;
    }
  }

  /**
   * Get connection count
   */
  getConnectionCount(): number {
    return this.players.size;
  }

  /**
   * Get connected players info
   */
  getConnectedPlayers(): Array<{ id: string; name: string; joinedAt: Date }> {
    return Array.from(this.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      joinedAt: p.joinedAt,
    }));
  }

  /**
   * Get active battles
   */
  getActiveBattles(): Battle[] {
    return Array.from(this.battles.values());
  }
}
