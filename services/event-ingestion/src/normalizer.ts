import crypto from 'crypto';
import {
  WorldEvent,
  EventType,
  EventSeverity,
  GeoLocation,
  GameImpact,
  GDELTArticle
} from '@geo-command/shared';

/**
 * Normalizes raw API data into WorldEvent format
 */
export class EventNormalizer {

  // Country code mapping (GDELT uses FIPS, we want ISO)
  private fipsToIso: Record<string, string> = {
    'US': 'US', 'RS': 'RU', 'CH': 'CN', 'UP': 'UA', 'UK': 'GB',
    'IR': 'IR', 'IS': 'IL', 'SY': 'SY', 'IZ': 'IQ', 'AF': 'AF',
    'PK': 'PK', 'IN': 'IN', 'TW': 'TW', 'KS': 'KR', 'KN': 'KP',
    'JA': 'JP', 'GM': 'DE', 'FR': 'FR', 'IT': 'IT', 'SP': 'ES',
    'PL': 'PL', 'RO': 'RO', 'TU': 'TR', 'SA': 'SA', 'EG': 'EG',
    'MX': 'MX', 'BR': 'BR', 'VE': 'VE', 'CO': 'CO', 'CB': 'KH',
    'TH': 'TH', 'VM': 'VN', 'MY': 'MY', 'ID': 'ID', 'AS': 'AU',
  };

  // Theme to event type mapping
  private themeToType: Record<string, EventType> = {
    'MILITARY': 'CONFLICT',
    'CONFLICT': 'CONFLICT',
    'WAR': 'CONFLICT',
    'ARMED_CONFLICT': 'CONFLICT',
    'TERROR': 'CONFLICT',
    'PROTEST': 'POLITICAL',
    'ELECTION': 'POLITICAL',
    'GOVERNMENT': 'POLITICAL',
    'DIPLOMACY': 'DIPLOMATIC',
    'SANCTIONS': 'ECONOMIC',
    'ECONOMY': 'ECONOMIC',
    'REFUGEES': 'HUMANITARIAN',
    'HUMANITARIAN': 'HUMANITARIAN',
    'FAMINE': 'HUMANITARIAN',
    'DISPLACED': 'HUMANITARIAN',
  };

  /**
   * Generate deterministic ID from URL
   */
  private generateId(url: string): string {
    return crypto.createHash('md5').update(url).digest('hex').substring(0, 16);
  }

  /**
   * Extract event type from GDELT themes
   */
  private extractEventType(themes: string[] | undefined): EventType {
    if (!themes || themes.length === 0) return 'POLITICAL';

    for (const theme of themes) {
      const baseTheme = theme.split('_')[0].toUpperCase();
      if (this.themeToType[baseTheme]) {
        return this.themeToType[baseTheme];
      }
    }

    return 'POLITICAL';
  }

  /**
   * Calculate severity from tone and themes
   * GDELT tone ranges from -100 (very negative) to +100 (very positive)
   */
  private calculateSeverity(tone: number, themes: string[] | undefined): EventSeverity {
    let severity = 5; // Base severity

    // More negative tone = higher severity
    if (tone < -5) severity += 2;
    if (tone < -10) severity += 1;
    if (tone < -20) severity += 1;

    // Certain themes increase severity
    const highSeverityThemes = ['WAR', 'TERROR', 'ARMED_CONFLICT', 'FAMINE', 'MASSACRE'];
    if (themes) {
      for (const theme of themes) {
        if (highSeverityThemes.some(t => theme.includes(t))) {
          severity += 1;
        }
      }
    }

    return Math.min(10, Math.max(1, severity)) as EventSeverity;
  }

  /**
   * Extract location from GDELT article
   */
  private extractLocation(article: GDELTArticle): GeoLocation {
    const location = article.locations?.[0];
    const countryCode = location?.countrycode || article.sourcecountry || 'XX';

    return {
      country: location?.fullname?.split(',')[0] || countryCode,
      countryCode: this.fipsToIso[countryCode] || countryCode,
      region: location?.adm1code,
      lat: location?.lat || 0,
      lng: location?.long || 0,
    };
  }

  /**
   * Extract actors (nations/organizations) from article
   */
  private extractActors(article: GDELTArticle): string[] {
    const actors: string[] = [];

    // Add source country
    if (article.sourcecountry) {
      const iso = this.fipsToIso[article.sourcecountry] || article.sourcecountry;
      actors.push(iso);
    }

    // Add mentioned locations as potential actors
    if (article.locations) {
      for (const loc of article.locations.slice(0, 3)) {
        const iso = this.fipsToIso[loc.countrycode] || loc.countrycode;
        if (!actors.includes(iso)) {
          actors.push(iso);
        }
      }
    }

    // Add mentioned organizations
    if (article.organizations) {
      for (const org of article.organizations.slice(0, 2)) {
        if (!actors.includes(org)) {
          actors.push(org);
        }
      }
    }

    return actors;
  }

  /**
   * Calculate game impact from event
   */
  private calculateGameImpact(
    eventType: EventType,
    severity: EventSeverity,
    actors: string[]
  ): GameImpact {
    const impact: GameImpact = {
      tensionChange: 0,
      stabilityChange: 0,
    };

    // Base tension from event type
    switch (eventType) {
      case 'CONFLICT':
        impact.tensionChange = severity * 2;
        impact.stabilityChange = -severity;
        break;
      case 'POLITICAL':
        impact.tensionChange = Math.floor(severity / 2);
        impact.stabilityChange = -Math.floor(severity / 3);
        break;
      case 'ECONOMIC':
        impact.tensionChange = Math.floor(severity / 2);
        impact.resourceChanges = {};
        break;
      case 'HUMANITARIAN':
        impact.stabilityChange = -severity;
        break;
      case 'DIPLOMATIC':
        impact.tensionChange = severity > 5 ? severity : -Math.floor(severity / 2);
        break;
    }

    // High severity events can spawn battles
    if (eventType === 'CONFLICT' && severity >= 7) {
      impact.spawnBattle = true;
    }

    return impact;
  }

  /**
   * Normalize a GDELT article into a WorldEvent
   */
  normalizeGDELT(article: GDELTArticle): WorldEvent | null {
    if (!article.url || !article.title) {
      return null;
    }

    const eventType = this.extractEventType(article.themes);
    const severity = this.calculateSeverity(article.tone, article.themes);
    const location = this.extractLocation(article);
    const actors = this.extractActors(article);
    const gameImpact = this.calculateGameImpact(eventType, severity, actors);

    return {
      id: this.generateId(article.url),
      type: eventType,
      severity,
      location,
      actors,
      headline: article.title.substring(0, 200),
      summary: article.title, // GDELT doesn't provide summaries in free API
      source: article.domain,
      sourceUrl: article.url,
      timestamp: new Date(article.seendate),
      processedAt: new Date(),
      gameImpact,
      raw: article,
    };
  }
}
