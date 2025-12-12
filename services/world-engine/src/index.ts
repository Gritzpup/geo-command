import express from 'express';
import Redis from 'ioredis';
import { createLogger, format, transports } from 'winston';
import { WorldSimulator } from './simulation/WorldSimulator';
import { WorldState } from '@geo-command/shared';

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
const PORT = parseInt(process.env.PORT || '4851', 10);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Redis clients (one for pub/sub, one for data)
const redis = new Redis(REDIS_URL);
const redisSub = new Redis(REDIS_URL);

// World simulator
let simulator: WorldSimulator;

// Express app
const app = express();
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'world-engine',
    tick: simulator?.getCurrentTick() || 0,
    gameTime: simulator?.getGameTime() || new Date(),
  });
});

// Get full world state
app.get('/api/world', async (req, res) => {
  try {
    const state = await simulator.getWorldState();
    res.json(state);
  } catch (error) {
    logger.error(`Failed to get world state: ${error}`);
    res.status(500).json({ error: 'Failed to get world state' });
  }
});

// Get specific nation
app.get('/api/nations/:id', async (req, res) => {
  try {
    const state = await simulator.getWorldState();
    const nation = state.nations[req.params.id];
    if (!nation) {
      return res.status(404).json({ error: 'Nation not found' });
    }
    res.json(nation);
  } catch (error) {
    logger.error(`Failed to get nation: ${error}`);
    res.status(500).json({ error: 'Failed to get nation' });
  }
});

// Get all nations
app.get('/api/nations', async (req, res) => {
  try {
    const state = await simulator.getWorldState();
    res.json({ nations: Object.values(state.nations) });
  } catch (error) {
    logger.error(`Failed to get nations: ${error}`);
    res.status(500).json({ error: 'Failed to get nations' });
  }
});

// Get tensions
app.get('/api/tensions', async (req, res) => {
  try {
    const state = await simulator.getWorldState();
    res.json({ tensions: state.tensions });
  } catch (error) {
    logger.error(`Failed to get tensions: ${error}`);
    res.status(500).json({ error: 'Failed to get tensions' });
  }
});

// Get active conflicts
app.get('/api/conflicts', async (req, res) => {
  try {
    const state = await simulator.getWorldState();
    res.json({ conflicts: state.activeConflicts });
  } catch (error) {
    logger.error(`Failed to get conflicts: ${error}`);
    res.status(500).json({ error: 'Failed to get conflicts' });
  }
});

// Manual tick (for testing)
app.post('/api/tick', async (req, res) => {
  try {
    await simulator.tick();
    const state = await simulator.getWorldState();
    res.json({ success: true, tick: state.tick });
  } catch (error) {
    logger.error(`Manual tick failed: ${error}`);
    res.status(500).json({ error: 'Tick failed' });
  }
});

// Start the simulation
async function main(): Promise<void> {
  try {
    // Test Redis connection
    await redis.ping();
    logger.info('Connected to Redis');

    // Subscribe to event channel
    await redisSub.subscribe('geo:events:new');
    logger.info('Subscribed to event channel');

    // Initialize world simulator
    simulator = new WorldSimulator(redis, logger);
    await simulator.initialize();
    logger.info('World simulator initialized');

    // Handle incoming events
    redisSub.on('message', async (channel, message) => {
      if (channel === 'geo:events:new') {
        try {
          const event = JSON.parse(message);
          await simulator.processEvent(event);
        } catch (error) {
          logger.error(`Failed to process event: ${error}`);
        }
      }
    });

    // Start simulation loop
    simulator.start();
    logger.info('World simulation started');

    // Start HTTP server
    app.listen(PORT, () => {
      logger.info(`World Engine running on port ${PORT}`);
    });
  } catch (error) {
    logger.error(`Failed to start world engine: ${error}`);
    process.exit(1);
  }
}

main();
