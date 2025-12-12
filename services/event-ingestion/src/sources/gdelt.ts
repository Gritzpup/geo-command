import axios from 'axios';
import { GDELTArticle, GDELTResponse } from '@geo-command/shared';

/**
 * GDELT (Global Database of Events, Language, and Tone) source
 *
 * GDELT monitors news from around the world and provides free API access.
 * Documentation: https://blog.gdeltproject.org/gdelt-doc-2-0-api-debuts/
 */
export class GDELTSource {
  private baseUrl: string;

  constructor() {
    this.baseUrl = process.env.GDELT_API_URL || 'https://api.gdeltproject.org/api/v2/doc/doc';
  }

  /**
   * Fetch recent conflict-related news
   */
  async fetchRecentConflictNews(limit: number = 50): Promise<GDELTArticle[]> {
    // GDELT query for conflict-related news
    // Themes: MILITARY, CONFLICT, WAR, PROTEST, TERROR
    const params = new URLSearchParams({
      query: 'theme:MILITARY OR theme:CONFLICT OR theme:WAR OR theme:ARMED_CONFLICT',
      mode: 'ArtList',
      maxrecords: limit.toString(),
      format: 'json',
      sort: 'DateDesc',
      timespan: '1d', // Last 24 hours
    });

    try {
      const response = await axios.get<GDELTResponse>(`${this.baseUrl}?${params}`);
      return response.data.articles || [];
    } catch (error) {
      console.error('GDELT fetch error:', error);
      return [];
    }
  }

  /**
   * Fetch news for a specific country
   */
  async fetchCountryNews(countryCode: string, limit: number = 20): Promise<GDELTArticle[]> {
    const params = new URLSearchParams({
      query: `sourcecountry:${countryCode} (theme:MILITARY OR theme:CONFLICT OR theme:POLITICAL)`,
      mode: 'ArtList',
      maxrecords: limit.toString(),
      format: 'json',
      sort: 'DateDesc',
      timespan: '2d',
    });

    try {
      const response = await axios.get<GDELTResponse>(`${this.baseUrl}?${params}`);
      return response.data.articles || [];
    } catch (error) {
      console.error(`GDELT country fetch error for ${countryCode}:`, error);
      return [];
    }
  }

  /**
   * Fetch humanitarian crisis news
   */
  async fetchHumanitarianNews(limit: number = 30): Promise<GDELTArticle[]> {
    const params = new URLSearchParams({
      query: 'theme:REFUGEES OR theme:HUMANITARIAN OR theme:FAMINE OR theme:DISPLACED',
      mode: 'ArtList',
      maxrecords: limit.toString(),
      format: 'json',
      sort: 'DateDesc',
      timespan: '1d',
    });

    try {
      const response = await axios.get<GDELTResponse>(`${this.baseUrl}?${params}`);
      return response.data.articles || [];
    } catch (error) {
      console.error('GDELT humanitarian fetch error:', error);
      return [];
    }
  }

  /**
   * Fetch political/diplomatic news
   */
  async fetchPoliticalNews(limit: number = 30): Promise<GDELTArticle[]> {
    const params = new URLSearchParams({
      query: 'theme:DIPLOMACY OR theme:SANCTIONS OR theme:ELECTION OR theme:GOVERNMENT',
      mode: 'ArtList',
      maxrecords: limit.toString(),
      format: 'json',
      sort: 'DateDesc',
      timespan: '1d',
    });

    try {
      const response = await axios.get<GDELTResponse>(`${this.baseUrl}?${params}`);
      return response.data.articles || [];
    } catch (error) {
      console.error('GDELT political fetch error:', error);
      return [];
    }
  }

  /**
   * Search for specific events
   */
  async searchEvents(query: string, limit: number = 20): Promise<GDELTArticle[]> {
    const params = new URLSearchParams({
      query,
      mode: 'ArtList',
      maxrecords: limit.toString(),
      format: 'json',
      sort: 'DateDesc',
      timespan: '7d',
    });

    try {
      const response = await axios.get<GDELTResponse>(`${this.baseUrl}?${params}`);
      return response.data.articles || [];
    } catch (error) {
      console.error('GDELT search error:', error);
      return [];
    }
  }
}
