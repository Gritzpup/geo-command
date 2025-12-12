/**
 * Real-world event types ingested from APIs
 */

export type EventType = 'CONFLICT' | 'POLITICAL' | 'ECONOMIC' | 'HUMANITARIAN' | 'DIPLOMATIC';

export type EventSeverity = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface GeoLocation {
  country: string;
  countryCode: string;
  region?: string;
  city?: string;
  lat: number;
  lng: number;
}

export interface GameImpact {
  tensionChange: number;
  stabilityChange?: number;
  resourceChanges?: Record<string, Record<string, number>>; // nationId -> resource -> delta
  relationChanges?: Record<string, Record<string, number>>; // nationId -> nationId -> delta
  spawnBattle?: boolean;
}

export interface WorldEvent {
  id: string;
  type: EventType;
  severity: EventSeverity;
  location: GeoLocation;
  actors: string[]; // Nation IDs or faction names
  headline: string;
  summary: string;
  source: string;
  sourceUrl?: string;
  timestamp: Date;
  processedAt: Date;
  gameImpact: GameImpact;
  raw?: unknown; // Original API response
}

export interface EventFilter {
  types?: EventType[];
  minSeverity?: EventSeverity;
  countries?: string[];
  since?: Date;
  limit?: number;
}

// GDELT-specific types
export interface GDELTArticle {
  url: string;
  title: string;
  seendate: string;
  socialimage?: string;
  domain: string;
  language: string;
  sourcecountry: string;
  tone: number;
  themes?: string[];
  locations?: GDELTLocation[];
  persons?: string[];
  organizations?: string[];
}

export interface GDELTLocation {
  type: number;
  fullname: string;
  countrycode: string;
  adm1code?: string;
  lat: number;
  long: number;
}

export interface GDELTResponse {
  articles: GDELTArticle[];
}
