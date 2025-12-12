/**
 * World state and nation types
 */

export type GovernmentType = 'DEMOCRACY' | 'AUTHORITARIAN' | 'THEOCRACY' | 'MILITARY_JUNTA' | 'FAILED_STATE' | 'OCCUPIED';

export interface Resources {
  oil: number;
  minerals: number;
  food: number;
  money: number;
  technology: number;
}

export interface Military {
  infantry: number;
  armor: number;
  artillery: number;
  air: number;
  naval: number;
  nuclear: number; // 0 = none, 1+ = warheads
}

export interface NationState {
  id: string;
  name: string;
  code: string; // ISO 3166-1 alpha-2
  capital: string;
  government: GovernmentType;
  leader?: string;
  resources: Resources;
  military: Military;
  stability: number; // 0-100
  economy: number; // 0-100, GDP-like score
  population: number; // millions
  allies: string[]; // nation IDs
  enemies: string[]; // nation IDs
  controlledRegions: string[];
  color: string; // hex color for map
}

export interface TensionPair {
  nationA: string;
  nationB: string;
  level: number; // 0-100, >80 = conflict likely
  reasons: string[];
  lastUpdated: Date;
}

export interface Conflict {
  id: string;
  name: string;
  type: 'WAR' | 'CIVIL_WAR' | 'INSURGENCY' | 'BORDER_SKIRMISH' | 'PROXY_WAR';
  belligerents: {
    sideA: string[]; // nation IDs
    sideB: string[];
  };
  location: {
    country: string;
    regions: string[];
  };
  startDate: Date;
  casualties: number;
  intensity: number; // 1-10
  isNoWin: boolean; // Flag for asymmetric conflicts
  activeBattles: string[]; // battle IDs
}

export interface WorldState {
  tick: number;
  gameTime: Date; // In-game time
  realTimeStart: Date;
  lastUpdate: Date;
  nations: Record<string, NationState>;
  tensions: TensionPair[];
  activeConflicts: Conflict[];
  recentEvents: string[]; // event IDs
  globalStability: number; // 0-100, average of all nations
}

export interface WorldConfig {
  tickIntervalMs: number; // How often simulation ticks
  timeScale: number; // Game hours per real hour
  tensionDecayRate: number; // Per tick
  conflictThreshold: number; // Tension level to spawn conflict
  maxActiveConflicts: number;
  maxRecentEvents: number;
}

export const DEFAULT_WORLD_CONFIG: WorldConfig = {
  tickIntervalMs: 10000, // 10 seconds
  timeScale: 24, // 1 real hour = 1 game day
  tensionDecayRate: 0.1, // Tensions slowly decrease
  conflictThreshold: 80,
  maxActiveConflicts: 10,
  maxRecentEvents: 100,
};
