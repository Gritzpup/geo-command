import express from 'express';
import Redis from 'ioredis';
import { createLogger, format, transports } from 'winston';
import { MissionGenerator } from './generator';
import { Mission, WorldEvent, Conflict } from '@geo-command/shared';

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
const PORT = parseInt(process.env.PORT || '4853', 10);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Redis clients
const redis = new Redis(REDIS_URL);
const redisSub = new Redis(REDIS_URL);

// Mission generator
const generator = new MissionGenerator(logger);

// Express app
const app = express();
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'mission-generator',
    aiEnabled: generator.isAIEnabled(),
  });
});

// Generate mission from event
app.post('/api/generate', async (req, res) => {
  try {
    const { event, conflict } = req.body;

    if (!event) {
      return res.status(400).json({ error: 'Event is required' });
    }

    const mission = await generator.generateMission(event, conflict);
    res.json({ mission });
  } catch (error) {
    logger.error(`Failed to generate mission: ${error}`);
    res.status(500).json({ error: 'Generation failed' });
  }
});

// Get recent generated missions
app.get('/api/missions', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string || '20', 10);
    const missionIds = await redis.lrange('geo:missions:recent', 0, limit - 1);
    const missions: Mission[] = [];

    for (const id of missionIds) {
      const missionData = await redis.get(`geo:mission:${id}`);
      if (missionData) {
        missions.push(JSON.parse(missionData));
      }
    }

    res.json({ missions, count: missions.length });
  } catch (error) {
    logger.error(`Failed to fetch missions: ${error}`);
    res.status(500).json({ error: 'Failed to fetch missions' });
  }
});

// Get specific mission
app.get('/api/missions/:id', async (req, res) => {
  try {
    const missionData = await redis.get(`geo:mission:${req.params.id}`);
    if (!missionData) {
      return res.status(404).json({ error: 'Mission not found' });
    }
    res.json({ mission: JSON.parse(missionData) });
  } catch (error) {
    logger.error(`Failed to fetch mission: ${error}`);
    res.status(500).json({ error: 'Failed to fetch mission' });
  }
});

// Store mission in Redis
async function storeMission(mission: Mission): Promise<void> {
  const key = `geo:mission:${mission.id}`;

  // Store the mission
  await redis.set(key, JSON.stringify(mission), 'EX', 86400 * 30); // 30 day TTL

  // Add to recent missions list
  await redis.lpush('geo:missions:recent', mission.id);
  await redis.ltrim('geo:missions:recent', 0, 99);

  // Publish for game server
  await redis.publish('geo:mission:created', JSON.stringify(mission));

  logger.info(`Stored mission: ${mission.title}`);
}

// Main startup
async function main(): Promise<void> {
  try {
    // Test Redis connection
    await redis.ping();
    logger.info('Connected to Redis');

    // Subscribe to battle spawn requests
    await redisSub.subscribe('geo:battle:spawn');
    logger.info('Subscribed to battle spawn channel');

    // Handle battle spawn requests
    redisSub.on('message', async (channel, message) => {
      if (channel === 'geo:battle:spawn') {
        try {
          const data = JSON.parse(message);
          logger.info(`Received battle spawn request: ${JSON.stringify(data)}`);

          // Generate mission for the battle
          const mission = await generator.generateMission(data.event, data);
          await storeMission(mission);
        } catch (error) {
          logger.error(`Failed to generate mission from spawn request: ${error}`);
        }
      }
    });

    // Start HTTP server
    app.listen(PORT, () => {
      logger.info(`Mission Generator running on port ${PORT}`);
      logger.info(`AI enabled: ${generator.isAIEnabled()}`);
    });
  } catch (error) {
    logger.error(`Failed to start mission generator: ${error}`);
    process.exit(1);
  }
}

main();
