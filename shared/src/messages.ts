/**
 * WebSocket message types for client-server communication
 */

import { Battle, BattleResult, Unit, Position } from './battle';
import { WorldState, NationState, Conflict } from './world';
import { WorldEvent } from './events';

// Message envelope
export interface WSMessage<T = unknown> {
  type: string;
  payload: T;
  timestamp: number;
  requestId?: string;
}

// =============================================================================
// Client -> Server Messages
// =============================================================================

export interface JoinLobbyPayload {
  playerName: string;
  playerId?: string; // For reconnection
}

export interface JoinBattlePayload {
  battleId: string;
  side: 'attacker' | 'defender' | 'spectator';
}

export interface LeaveBattlePayload {
  battleId: string;
}

export interface UnitCommandPayload {
  battleId: string;
  unitIds: string[];
  command: 'MOVE' | 'ATTACK' | 'DEFEND' | 'RETREAT';
  target: Position | string; // Position or unit ID
}

export interface RequestWorldStatePayload {
  fullState?: boolean; // Request full state vs delta
}

export interface RequestBattleListPayload {
  includeAI?: boolean; // Include AI-only battles
  conflictId?: string; // Filter by conflict
}

// =============================================================================
// Server -> Client Messages
// =============================================================================

export interface WelcomePayload {
  playerId: string;
  serverVersion: string;
  worldTime: Date;
}

export interface WorldStateUpdatePayload {
  state: WorldState;
  isDelta: boolean;
}

export interface NationUpdatePayload {
  nation: NationState;
}

export interface EventOccurredPayload {
  event: WorldEvent;
}

export interface ConflictStartedPayload {
  conflict: Conflict;
}

export interface ConflictEndedPayload {
  conflictId: string;
  resolution: string;
}

export interface BattleListPayload {
  battles: Battle[];
}

export interface BattleStartedPayload {
  battle: Battle;
}

export interface BattleUpdatePayload {
  battleId: string;
  units: Unit[];
  tick: number;
}

export interface BattleEndedPayload {
  result: BattleResult;
}

export interface PlayerJoinedPayload {
  battleId: string;
  playerId: string;
  playerName: string;
  side: 'attacker' | 'defender' | 'spectator';
}

export interface PlayerLeftPayload {
  battleId: string;
  playerId: string;
}

export interface ErrorPayload {
  code: string;
  message: string;
  requestId?: string;
}

// =============================================================================
// Message Type Constants
// =============================================================================

export const MessageTypes = {
  // Client -> Server
  JOIN_LOBBY: 'JOIN_LOBBY',
  JOIN_BATTLE: 'JOIN_BATTLE',
  LEAVE_BATTLE: 'LEAVE_BATTLE',
  UNIT_COMMAND: 'UNIT_COMMAND',
  REQUEST_WORLD_STATE: 'REQUEST_WORLD_STATE',
  REQUEST_BATTLE_LIST: 'REQUEST_BATTLE_LIST',
  PING: 'PING',

  // Server -> Client
  WELCOME: 'WELCOME',
  WORLD_STATE_UPDATE: 'WORLD_STATE_UPDATE',
  NATION_UPDATE: 'NATION_UPDATE',
  EVENT_OCCURRED: 'EVENT_OCCURRED',
  CONFLICT_STARTED: 'CONFLICT_STARTED',
  CONFLICT_ENDED: 'CONFLICT_ENDED',
  BATTLE_LIST: 'BATTLE_LIST',
  BATTLE_STARTED: 'BATTLE_STARTED',
  BATTLE_UPDATE: 'BATTLE_UPDATE',
  BATTLE_ENDED: 'BATTLE_ENDED',
  PLAYER_JOINED: 'PLAYER_JOINED',
  PLAYER_LEFT: 'PLAYER_LEFT',
  PONG: 'PONG',
  ERROR: 'ERROR',
} as const;

export type MessageType = typeof MessageTypes[keyof typeof MessageTypes];
