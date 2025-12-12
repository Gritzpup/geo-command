// Re-export shared types for convenience
export * from '@geo-command/shared';

// Service-specific types

export interface IngestionStats {
  totalEventsProcessed: number;
  eventsLast24h: number;
  byType: Record<string, number>;
  byCountry: Record<string, number>;
  lastFetchTime: Date;
  sourcesOnline: string[];
}

export interface SourceConfig {
  name: string;
  enabled: boolean;
  pollIntervalMs: number;
  apiKey?: string;
  baseUrl: string;
}
