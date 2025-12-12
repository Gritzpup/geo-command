/**
 * Battle and mission types
 */

export type BattleStatus = 'PREPARING' | 'ACTIVE' | 'PAUSED' | 'CONCLUDED';

export type MissionType = 'DEFENSE' | 'OFFENSE' | 'LIBERATION' | 'HUMANITARIAN' | 'COVERT' | 'NO_WIN';

export type UnitType = 'INFANTRY' | 'ARMOR' | 'ARTILLERY' | 'HELICOPTER' | 'FIGHTER' | 'BOMBER' | 'NAVAL';

export interface Position {
  x: number;
  y: number;
}

export interface Unit {
  id: string;
  type: UnitType;
  faction: string;
  position: Position;
  health: number; // 0-100
  morale: number; // 0-100
  experience: number; // 0-100
  isPlayerControlled: boolean;
}

export interface BattleForces {
  factionId: string;
  nationId: string;
  units: Unit[];
  reinforcements: number;
  supplyLevel: number; // 0-100
}

export interface BattleObjective {
  id: string;
  type: 'CAPTURE' | 'DEFEND' | 'DESTROY' | 'EVACUATE' | 'SURVIVE';
  description: string;
  position?: Position;
  targetId?: string;
  timeLimit?: number; // seconds
  isOptional: boolean;
  isCompleted: boolean;
}

export interface Battle {
  id: string;
  conflictId: string;
  name: string;
  status: BattleStatus;
  missionType: MissionType;
  location: {
    country: string;
    region: string;
    mapId: string;
  };
  forces: {
    attacker: BattleForces;
    defender: BattleForces;
  };
  objectives: BattleObjective[];
  startTime: Date;
  duration: number; // seconds elapsed
  isNoWin: boolean;
  playerSlots: {
    attacker: string | null; // player ID or null for AI
    defender: string | null;
  };
  spectators: string[]; // player IDs
}

export interface Mission {
  id: string;
  battleId: string;
  type: MissionType;
  title: string;
  briefing: string; // AI-generated narrative
  objectives: BattleObjective[];
  difficulty: 1 | 2 | 3 | 4 | 5;
  isNoWin: boolean;
  realWorldContext: string; // The actual event this is based on
  generatedAt: Date;
}

export interface BattleResult {
  battleId: string;
  winner: 'ATTACKER' | 'DEFENDER' | 'DRAW' | 'ONGOING';
  casualties: {
    attacker: number;
    defender: number;
    civilian: number;
  };
  territoryCaptured: string[];
  worldImpact: {
    tensionChanges: Record<string, number>;
    stabilityChanges: Record<string, number>;
    resourceChanges: Record<string, Record<string, number>>;
  };
  duration: number;
  playerPerformance?: {
    playerId: string;
    score: number;
    objectivesCompleted: number;
    unitsLost: number;
    unitsDestroyed: number;
  };
}
