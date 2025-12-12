import express from 'express';
import { createServer } from 'http';
import Redis from 'ioredis';
import { createLogger, format, transports } from 'winston';
import { GameWebSocketServer } from './WebSocketServer';

// Logger setup
const logger = createLogger({
  level: 'info',
  format: format.combine(
    format.timestamp(),
    format.colorize(),
    format.printf(({ timestamp, level, message }) => `${timestamp} [${level}]: ${message}`)
  ),
  transports: [new transports.Console()],
});

// Configuration
const PORT = parseInt(process.env.PORT || '4850', 10);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Redis clients
const redis = new Redis(REDIS_URL);
const redisSub = new Redis(REDIS_URL);

// Express app
const app = express();
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'game-server',
    connections: wsServer?.getConnectionCount() || 0,
  });
});

// Get connected players
app.get('/api/players', (req, res) => {
  const players = wsServer?.getConnectedPlayers() || [];
  res.json({ players, count: players.length });
});

// Get active battles
app.get('/api/battles', (req, res) => {
  const battles = wsServer?.getActiveBattles() || [];
  res.json({ battles, count: battles.length });
});

// Create HTTP server
const server = createServer(app);

// WebSocket server
let wsServer: GameWebSocketServer;

// Main startup
async function main(): Promise<void> {
  try {
    // Test Redis connection
    await redis.ping();
    logger.info('Connected to Redis');

    // Subscribe to world updates
    await redisSub.subscribe('geo:world:update', 'geo:events:new', 'geo:conflict:started', 'geo:battle:spawn');
    logger.info('Subscribed to Redis channels');

    // Create WebSocket server
    wsServer = new GameWebSocketServer(server, redis, logger);

    // Forward Redis messages to WebSocket clients
    redisSub.on('message', (channel, message) => {
      try {
        const data = JSON.parse(message);
        wsServer.broadcastFromChannel(channel, data);
      } catch (error) {
        logger.error(`Failed to broadcast from channel ${channel}: ${error}`);
      }
    });

    // Start server
    server.listen(PORT, () => {
      logger.info(`Game Server running on port ${PORT}`);
      logger.info(`WebSocket endpoint: ws://localhost:${PORT}`);
    });
  } catch (error) {
    logger.error(`Failed to start game server: ${error}`);
    process.exit(1);
  }
}

main();
