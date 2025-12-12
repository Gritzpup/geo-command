import Redis from 'ioredis';
import { v4 as uuid } from 'uuid';
import {
  WorldState,
  WorldConfig,
  DEFAULT_WORLD_CONFIG,
  NationState,
  TensionPair,
  Conflict,
  WorldEvent,
} from '@geo-command/shared';
import { INITIAL_NATIONS } from './NationManager';

export class WorldSimulator {
  private redis: Redis;
  private logger: any;
  private config: WorldConfig;
  private state: WorldState;
  private tickInterval: NodeJS.Timeout | null = null;

  constructor(redis: Redis, logger: any, config?: Partial<WorldConfig>) {
    this.redis = redis;
    this.logger = logger;
    this.config = { ...DEFAULT_WORLD_CONFIG, ...config };
    this.state = this.createInitialState();
  }

  /**
   * Create initial world state
   */
  private createInitialState(): WorldState {
    const nations: Record<string, NationState> = {};
    for (const nation of INITIAL_NATIONS) {
      nations[nation.id] = nation;
    }

    // Initialize tensions between rival nations
    const tensions: TensionPair[] = [
      { nationA: 'US', nationB: 'RU', level: 65, reasons: ['Geopolitical rivalry'], lastUpdated: new Date() },
      { nationA: 'US', nationB: 'CN', level: 55, reasons: ['Trade tensions'], lastUpdated: new Date() },
      { nationA: 'RU', nationB: 'UA', level: 95, reasons: ['Ongoing conflict'], lastUpdated: new Date() },
      { nationA: 'CN', nationB: 'TW', level: 70, reasons: ['Territorial claims'], lastUpdated: new Date() },
      { nationA: 'IR', nationB: 'IL', level: 85, reasons: ['Regional rivalry'], lastUpdated: new Date() },
    ];

    return {
      tick: 0,
      gameTime: new Date(),
      realTimeStart: new Date(),
      lastUpdate: new Date(),
      nations,
      tensions,
      activeConflicts: [
        // Start with the Ukraine conflict active
        {
          id: 'conflict-ua-ru',
          name: 'Russo-Ukrainian War',
          type: 'WAR',
          belligerents: {
            sideA: ['UA'],
            sideB: ['RU'],
          },
          location: {
            country: 'UA',
            regions: ['Donetsk', 'Luhansk', 'Kherson', 'Zaporizhzhia'],
          },
          startDate: new Date('2022-02-24'),
          casualties: 500000,
          intensity: 9,
          isNoWin: true, // Asymmetric - defender outmatched
          activeBattles: [],
        }
      ],
      recentEvents: [],
      globalStability: 60,
    };
  }

  /**
   * Initialize from Redis or create fresh state
   */
  async initialize(): Promise<void> {
    const savedState = await this.redis.get('geo:world:state');
    if (savedState) {
      this.state = JSON.parse(savedState);
      this.logger.info(`Loaded world state at tick ${this.state.tick}`);
    } else {
      await this.saveState();
      this.logger.info('Created new world state');
    }
  }

  /**
   * Save current state to Redis
   */
  async saveState(): Promise<void> {
    await this.redis.set('geo:world:state', JSON.stringify(this.state));
    await this.redis.publish('geo:world:update', JSON.stringify({
      tick: this.state.tick,
      gameTime: this.state.gameTime,
      globalStability: this.state.globalStability,
    }));
  }

  /**
   * Get current world state
   */
  async getWorldState(): Promise<WorldState> {
    return this.state;
  }

  /**
   * Get current tick
   */
  getCurrentTick(): number {
    return this.state.tick;
  }

  /**
   * Get current game time
   */
  getGameTime(): Date {
    return this.state.gameTime;
  }

  /**
   * Process an incoming world event
   */
  async processEvent(event: WorldEvent): Promise<void> {
    this.logger.info(`Processing event: ${event.headline}`);

    // Apply tension changes
    if (event.gameImpact.tensionChange !== 0) {
      this.applyTensionChange(event.actors, event.gameImpact.tensionChange);
    }

    // Apply stability changes
    if (event.gameImpact.stabilityChange && event.location.countryCode) {
      this.applyStabilityChange(event.location.countryCode, event.gameImpact.stabilityChange);
    }

    // Check if this should spawn a battle
    if (event.gameImpact.spawnBattle) {
      await this.considerSpawningBattle(event);
    }

    // Add to recent events
    this.state.recentEvents.unshift(event.id);
    if (this.state.recentEvents.length > this.config.maxRecentEvents) {
      this.state.recentEvents.pop();
    }

    await this.saveState();
  }

  /**
   * Apply tension change between actors
   */
  private applyTensionChange(actors: string[], change: number): void {
    if (actors.length < 2) return;

    // Apply tension between first two actors
    const [a, b] = actors;
    let tension = this.state.tensions.find(
      t => (t.nationA === a && t.nationB === b) || (t.nationA === b && t.nationB === a)
    );

    if (!tension) {
      tension = {
        nationA: a,
        nationB: b,
        level: 50,
        reasons: [],
        lastUpdated: new Date(),
      };
      this.state.tensions.push(tension);
    }

    tension.level = Math.max(0, Math.min(100, tension.level + change));
    tension.lastUpdated = new Date();

    this.logger.debug(`Tension ${a}-${b}: ${tension.level} (${change > 0 ? '+' : ''}${change})`);

    // Check for conflict threshold
    if (tension.level >= this.config.conflictThreshold) {
      this.checkForConflictEscalation(tension);
    }
  }

  /**
   * Apply stability change to a nation
   */
  private applyStabilityChange(nationId: string, change: number): void {
    const nation = this.state.nations[nationId];
    if (!nation) return;

    nation.stability = Math.max(0, Math.min(100, nation.stability + change));
    this.logger.debug(`${nation.name} stability: ${nation.stability} (${change > 0 ? '+' : ''}${change})`);
  }

  /**
   * Check if tension should escalate to conflict
   */
  private checkForConflictEscalation(tension: TensionPair): void {
    // Check if conflict already exists
    const existingConflict = this.state.activeConflicts.find(c =>
      c.belligerents.sideA.includes(tension.nationA) && c.belligerents.sideB.includes(tension.nationB) ||
      c.belligerents.sideA.includes(tension.nationB) && c.belligerents.sideB.includes(tension.nationA)
    );

    if (existingConflict) {
      // Increase intensity
      existingConflict.intensity = Math.min(10, existingConflict.intensity + 1);
      return;
    }

    // Don't exceed max conflicts
    if (this.state.activeConflicts.length >= this.config.maxActiveConflicts) return;

    // Spawn new conflict
    const nationA = this.state.nations[tension.nationA];
    const nationB = this.state.nations[tension.nationB];

    if (!nationA || !nationB) return;

    // Determine if this is a no-win scenario (one side heavily outmatched)
    const militaryA = this.calculateMilitaryPower(nationA);
    const militaryB = this.calculateMilitaryPower(nationB);
    const ratio = Math.max(militaryA, militaryB) / Math.min(militaryA, militaryB);
    const isNoWin = ratio > 3;

    const conflict: Conflict = {
      id: `conflict-${uuid().substring(0, 8)}`,
      name: `${nationA.name}-${nationB.name} Conflict`,
      type: 'BORDER_SKIRMISH',
      belligerents: {
        sideA: [tension.nationA],
        sideB: [tension.nationB],
      },
      location: {
        country: militaryA < militaryB ? tension.nationA : tension.nationB,
        regions: [],
      },
      startDate: new Date(),
      casualties: 0,
      intensity: Math.floor(tension.level / 20),
      isNoWin,
      activeBattles: [],
    };

    this.state.activeConflicts.push(conflict);
    this.logger.info(`New conflict started: ${conflict.name}${isNoWin ? ' (NO-WIN)' : ''}`);

    // Publish conflict event
    this.redis.publish('geo:conflict:started', JSON.stringify(conflict));
  }

  /**
   * Calculate military power score for a nation
   */
  private calculateMilitaryPower(nation: NationState): number {
    return (
      nation.military.infantry * 1 +
      nation.military.armor * 3 +
      nation.military.artillery * 2 +
      nation.military.air * 5 +
      nation.military.naval * 4 +
      nation.military.nuclear * 100
    );
  }

  /**
   * Consider spawning a battle from an event
   */
  private async considerSpawningBattle(event: WorldEvent): Promise<void> {
    // Find relevant conflict
    const conflict = this.state.activeConflicts.find(c =>
      c.location.country === event.location.countryCode
    );

    if (!conflict) return;

    // Would spawn battle here - for now just log
    this.logger.info(`Battle could spawn for conflict ${conflict.name} from event: ${event.headline}`);

    // Publish to game server for battle creation
    await this.redis.publish('geo:battle:spawn', JSON.stringify({
      conflictId: conflict.id,
      event: event,
      location: event.location,
    }));
  }

  /**
   * Run one simulation tick
   */
  async tick(): Promise<void> {
    this.state.tick++;
    this.state.lastUpdate = new Date();

    // Advance game time
    const msPerTick = this.config.tickIntervalMs;
    const gameHoursPerTick = (this.config.timeScale * msPerTick) / (1000 * 60 * 60);
    this.state.gameTime = new Date(this.state.gameTime.getTime() + gameHoursPerTick * 60 * 60 * 1000);

    // Decay tensions slowly (peace trend)
    for (const tension of this.state.tensions) {
      if (tension.level > 30) {
        tension.level = Math.max(30, tension.level - this.config.tensionDecayRate);
      }
    }

    // Update global stability
    const stabilities = Object.values(this.state.nations).map(n => n.stability);
    this.state.globalStability = stabilities.reduce((a, b) => a + b, 0) / stabilities.length;

    // Active conflicts cause casualties and resource drain
    for (const conflict of this.state.activeConflicts) {
      conflict.casualties += conflict.intensity * 10;

      // Drain defender resources
      for (const nationId of conflict.belligerents.sideB) {
        const nation = this.state.nations[nationId];
        if (nation) {
          nation.resources.money = Math.max(0, nation.resources.money - conflict.intensity);
          nation.stability = Math.max(0, nation.stability - 0.1 * conflict.intensity);
        }
      }
    }

    await this.saveState();
  }

  /**
   * Start the simulation loop
   */
  start(): void {
    if (this.tickInterval) return;

    this.tickInterval = setInterval(async () => {
      try {
        await this.tick();
        this.logger.debug(`Tick ${this.state.tick} - Game time: ${this.state.gameTime.toISOString()}`);
      } catch (error) {
        this.logger.error(`Tick error: ${error}`);
      }
    }, this.config.tickIntervalMs);

    this.logger.info(`Simulation started with ${this.config.tickIntervalMs}ms tick interval`);
  }

  /**
   * Stop the simulation loop
   */
  stop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
      this.logger.info('Simulation stopped');
    }
  }
}
