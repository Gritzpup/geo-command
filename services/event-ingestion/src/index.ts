import express from 'express';
import Redis from 'ioredis';
import { createLogger, format, transports } from 'winston';
import { GDELTSource } from './sources/gdelt';
import { EventNormalizer } from './normalizer';
import { WorldEvent } from '@geo-command/shared';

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
const PORT = parseInt(process.env.PORT || '4852', 10);
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const POLL_INTERVAL_MS = parseInt(process.env.POLL_INTERVAL_MS || '60000', 10);

// Redis client
const redis = new Redis(REDIS_URL);

// Event sources
const gdelt = new GDELTSource();
const normalizer = new EventNormalizer();

// Express app for health checks and API
const app = express();
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'event-ingestion' });
});

// Get recent events
app.get('/api/events', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string || '50', 10);
    const eventIds = await redis.lrange('geo:events:recent', 0, limit - 1);
    const events: WorldEvent[] = [];

    for (const id of eventIds) {
      const eventData = await redis.get(`geo:event:${id}`);
      if (eventData) {
        events.push(JSON.parse(eventData));
      }
    }

    res.json({ events, count: events.length });
  } catch (error) {
    logger.error(`Failed to fetch events: ${error}`);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

// Get events by country
app.get('/api/events/country/:code', async (req, res) => {
  try {
    const { code } = req.params;
    const limit = parseInt(req.query.limit as string || '20', 10);
    const eventIds = await redis.lrange(`geo:events:country:${code.toUpperCase()}`, 0, limit - 1);
    const events: WorldEvent[] = [];

    for (const id of eventIds) {
      const eventData = await redis.get(`geo:event:${id}`);
      if (eventData) {
        events.push(JSON.parse(eventData));
      }
    }

    res.json({ events, count: events.length, country: code.toUpperCase() });
  } catch (error) {
    logger.error(`Failed to fetch events for country ${req.params.code}: ${error}`);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

// Manually trigger a fetch (for testing)
app.post('/api/fetch', async (req, res) => {
  try {
    const events = await fetchAndStoreEvents();
    res.json({ success: true, eventsProcessed: events.length });
  } catch (error) {
    logger.error(`Manual fetch failed: ${error}`);
    res.status(500).json({ error: 'Fetch failed' });
  }
});

// Store event in Redis
async function storeEvent(event: WorldEvent): Promise<void> {
  const key = `geo:event:${event.id}`;

  // Store the full event
  await redis.set(key, JSON.stringify(event), 'EX', 86400 * 7); // 7 day TTL

  // Add to recent events list
  await redis.lpush('geo:events:recent', event.id);
  await redis.ltrim('geo:events:recent', 0, 999); // Keep last 1000

  // Index by country
  if (event.location.countryCode) {
    await redis.lpush(`geo:events:country:${event.location.countryCode}`, event.id);
    await redis.ltrim(`geo:events:country:${event.location.countryCode}`, 0, 99);
  }

  // Index by type
  await redis.lpush(`geo:events:type:${event.type}`, event.id);
  await redis.ltrim(`geo:events:type:${event.type}`, 0, 99);

  // Publish to channel for real-time subscribers
  await redis.publish('geo:events:new', JSON.stringify(event));
}

// Fetch events from all sources and store them
async function fetchAndStoreEvents(): Promise<WorldEvent[]> {
  logger.info('Fetching events from sources...');
  const allEvents: WorldEvent[] = [];

  try {
    // Fetch from GDELT
    const gdeltArticles = await gdelt.fetchRecentConflictNews();
    logger.info(`Fetched ${gdeltArticles.length} articles from GDELT`);

    // Normalize and dedupe
    for (const article of gdeltArticles) {
      const event = normalizer.normalizeGDELT(article);
      if (event) {
        // Check if we've already processed this event (by URL hash)
        const exists = await redis.exists(`geo:event:${event.id}`);
        if (!exists) {
          await storeEvent(event);
          allEvents.push(event);
          logger.debug(`Stored event: ${event.headline}`);
        }
      }
    }

    logger.info(`Processed ${allEvents.length} new events`);
  } catch (error) {
    logger.error(`Error fetching events: ${error}`);
  }

  return allEvents;
}

// Main polling loop
async function startPolling(): Promise<void> {
  logger.info(`Starting event polling every ${POLL_INTERVAL_MS / 1000}s`);

  // Initial fetch
  await fetchAndStoreEvents();

  // Poll periodically
  setInterval(async () => {
    await fetchAndStoreEvents();
  }, POLL_INTERVAL_MS);
}

// Start server
async function main(): Promise<void> {
  try {
    // Test Redis connection
    await redis.ping();
    logger.info('Connected to Redis');

    // Start polling for events
    await startPolling();

    // Start HTTP server
    app.listen(PORT, () => {
      logger.info(`Event Ingestion service running on port ${PORT}`);
    });
  } catch (error) {
    logger.error(`Failed to start service: ${error}`);
    process.exit(1);
  }
}

main();
