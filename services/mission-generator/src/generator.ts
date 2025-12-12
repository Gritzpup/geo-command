import Anthropic from '@anthropic-ai/sdk';
import { v4 as uuid } from 'uuid';
import {
  Mission,
  MissionType,
  BattleObjective,
  WorldEvent,
  Conflict,
} from '@geo-command/shared';
import { BRIEFING_PROMPT, SCENARIO_PROMPT } from './prompts/briefing';

export class MissionGenerator {
  private anthropic: Anthropic | null = null;
  private logger: any;
  private model: string;
  private maxTokens: number;

  constructor(logger: any) {
    this.logger = logger;
    this.model = process.env.AI_MODEL || 'claude-3-haiku-20240307';
    this.maxTokens = parseInt(process.env.MAX_TOKENS || '1024', 10);

    // Initialize Anthropic client if API key is available
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (apiKey) {
      this.anthropic = new Anthropic({ apiKey });
      this.logger.info('Anthropic client initialized');
    } else {
      this.logger.warn('No ANTHROPIC_API_KEY found - using fallback generation');
    }
  }

  /**
   * Check if AI generation is enabled
   */
  isAIEnabled(): boolean {
    return this.anthropic !== null;
  }

  /**
   * Generate a mission from a world event
   */
  async generateMission(event: WorldEvent, conflict?: Conflict): Promise<Mission> {
    const missionType = this.determineMissionType(event, conflict);
    const isNoWin = conflict?.isNoWin || this.detectNoWinScenario(event);
    const difficulty = this.calculateDifficulty(event, conflict);

    let briefing: string;
    let title: string;

    if (this.anthropic) {
      const generated = await this.generateWithAI(event, conflict, missionType, isNoWin);
      briefing = generated.briefing;
      title = generated.title;
    } else {
      const generated = this.generateFallback(event, conflict, missionType, isNoWin);
      briefing = generated.briefing;
      title = generated.title;
    }

    const objectives = this.generateObjectives(missionType, isNoWin);

    const mission: Mission = {
      id: `mission-${uuid().substring(0, 8)}`,
      battleId: '', // Will be assigned when battle is created
      type: missionType,
      title,
      briefing,
      objectives,
      difficulty,
      isNoWin,
      realWorldContext: event.headline,
      generatedAt: new Date(),
    };

    return mission;
  }

  /**
   * Generate mission content using Claude
   */
  private async generateWithAI(
    event: WorldEvent,
    conflict: Conflict | undefined,
    missionType: MissionType,
    isNoWin: boolean
  ): Promise<{ title: string; briefing: string }> {
    if (!this.anthropic) {
      return this.generateFallback(event, conflict, missionType, isNoWin);
    }

    const prompt = BRIEFING_PROMPT
      .replace('{EVENT_HEADLINE}', event.headline)
      .replace('{EVENT_TYPE}', event.type)
      .replace('{LOCATION}', `${event.location.country} (${event.location.countryCode})`)
      .replace('{ACTORS}', event.actors.join(', '))
      .replace('{MISSION_TYPE}', missionType)
      .replace('{IS_NO_WIN}', isNoWin ? 'YES - This is an asymmetric conflict where the defender is heavily outmatched' : 'NO')
      .replace('{CONFLICT_CONTEXT}', conflict ? `Ongoing conflict: ${conflict.name}, Intensity: ${conflict.intensity}/10` : 'No ongoing conflict');

    try {
      const response = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: this.maxTokens,
        messages: [{ role: 'user', content: prompt }],
      });

      const content = response.content[0];
      if (content.type === 'text') {
        // Parse the response - expecting JSON with title and briefing
        try {
          const parsed = JSON.parse(content.text);
          return {
            title: parsed.title || this.generateFallbackTitle(event, missionType),
            briefing: parsed.briefing || content.text,
          };
        } catch {
          // If not JSON, use the text as briefing
          return {
            title: this.generateFallbackTitle(event, missionType),
            briefing: content.text,
          };
        }
      }
    } catch (error) {
      this.logger.error(`AI generation failed: ${error}`);
    }

    return this.generateFallback(event, conflict, missionType, isNoWin);
  }

  /**
   * Generate mission content without AI
   */
  private generateFallback(
    event: WorldEvent,
    conflict: Conflict | undefined,
    missionType: MissionType,
    isNoWin: boolean
  ): { title: string; briefing: string } {
    const title = this.generateFallbackTitle(event, missionType);
    const location = event.location.country;
    const actors = event.actors.join(' and ');

    let briefing = `INTELLIGENCE BRIEFING\n\n`;
    briefing += `SITUATION: ${event.headline}\n\n`;
    briefing += `LOCATION: ${location}\n`;
    briefing += `INVOLVED PARTIES: ${actors}\n\n`;

    switch (missionType) {
      case 'DEFENSE':
        briefing += `Your mission is to defend key positions in ${location} against hostile forces. `;
        briefing += `Hold the line and protect civilian infrastructure.`;
        break;
      case 'OFFENSE':
        briefing += `Your mission is to push back enemy forces and reclaim strategic territory. `;
        briefing += `Neutralize hostile positions while minimizing collateral damage.`;
        break;
      case 'LIBERATION':
        briefing += `Your mission is to liberate occupied territory in ${location}. `;
        briefing += `Free civilian populations and restore local governance.`;
        break;
      case 'HUMANITARIAN':
        briefing += `Your mission is to provide humanitarian assistance in ${location}. `;
        briefing += `Evacuate civilians, deliver supplies, and establish safe zones.`;
        break;
      case 'COVERT':
        briefing += `Your mission is to conduct covert operations in ${location}. `;
        briefing += `Gather intelligence and sabotage enemy infrastructure without detection.`;
        break;
      case 'NO_WIN':
        briefing += `COMMANDER'S WARNING: This is an asymmetric engagement. `;
        briefing += `Enemy forces significantly outnumber and outgun our position. `;
        briefing += `Your mission is to hold as long as possible and extract maximum cost from the enemy. `;
        briefing += `Survival is victory. Every minute you hold buys time for evacuation.`;
        break;
    }

    if (isNoWin && missionType !== 'NO_WIN') {
      briefing += `\n\n⚠️ ADVISORY: Intelligence indicates this may be an unwinnable engagement. Prepare for tactical withdrawal if necessary.`;
    }

    return { title, briefing };
  }

  /**
   * Generate fallback title
   */
  private generateFallbackTitle(event: WorldEvent, missionType: MissionType): string {
    const prefixes: Record<MissionType, string[]> = {
      'DEFENSE': ['Operation Shield', 'Operation Fortress', 'Operation Bastion'],
      'OFFENSE': ['Operation Thunder', 'Operation Strike', 'Operation Storm'],
      'LIBERATION': ['Operation Freedom', 'Operation Liberty', 'Operation Dawn'],
      'HUMANITARIAN': ['Operation Mercy', 'Operation Hope', 'Operation Lifeline'],
      'COVERT': ['Operation Shadow', 'Operation Ghost', 'Operation Phantom'],
      'NO_WIN': ['Operation Last Stand', 'Operation Final Hour', 'Operation Alamo'],
    };

    const options = prefixes[missionType];
    const prefix = options[Math.floor(Math.random() * options.length)];
    return `${prefix}: ${event.location.country}`;
  }

  /**
   * Determine mission type from event
   */
  private determineMissionType(event: WorldEvent, conflict?: Conflict): MissionType {
    // No-win scenarios
    if (conflict?.isNoWin || this.detectNoWinScenario(event)) {
      return 'NO_WIN';
    }

    // Humanitarian events
    if (event.type === 'HUMANITARIAN') {
      return 'HUMANITARIAN';
    }

    // High severity conflicts
    if (event.type === 'CONFLICT' && event.severity >= 8) {
      return Math.random() > 0.5 ? 'DEFENSE' : 'OFFENSE';
    }

    // Medium severity
    if (event.severity >= 5) {
      const types: MissionType[] = ['DEFENSE', 'OFFENSE', 'COVERT'];
      return types[Math.floor(Math.random() * types.length)];
    }

    // Lower severity - more varied missions
    const types: MissionType[] = ['DEFENSE', 'COVERT', 'HUMANITARIAN'];
    return types[Math.floor(Math.random() * types.length)];
  }

  /**
   * Detect if this is a no-win scenario based on event
   */
  private detectNoWinScenario(event: WorldEvent): boolean {
    // Ukraine-Russia type scenarios
    const noWinCountries = ['UA', 'PS', 'YE', 'SY'];
    if (noWinCountries.includes(event.location.countryCode)) {
      return event.severity >= 7;
    }

    // Very high severity with humanitarian elements
    return event.type === 'CONFLICT' && event.severity >= 9;
  }

  /**
   * Calculate mission difficulty
   */
  private calculateDifficulty(event: WorldEvent, conflict?: Conflict): 1 | 2 | 3 | 4 | 5 {
    let difficulty = Math.ceil(event.severity / 2) as 1 | 2 | 3 | 4 | 5;

    if (conflict) {
      difficulty = Math.min(5, Math.max(1, Math.ceil(conflict.intensity / 2))) as 1 | 2 | 3 | 4 | 5;
    }

    return difficulty;
  }

  /**
   * Generate objectives based on mission type
   */
  private generateObjectives(missionType: MissionType, isNoWin: boolean): BattleObjective[] {
    const objectives: BattleObjective[] = [];

    switch (missionType) {
      case 'DEFENSE':
        objectives.push({
          id: 'obj-1',
          type: 'DEFEND',
          description: 'Hold the command center for 15 minutes',
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-2',
          type: 'DEFEND',
          description: 'Protect civilian evacuation routes',
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-3',
          type: 'DESTROY',
          description: 'Destroy enemy armor column',
          isOptional: true,
          isCompleted: false,
        });
        break;

      case 'OFFENSE':
        objectives.push({
          id: 'obj-1',
          type: 'CAPTURE',
          description: 'Capture the strategic checkpoint',
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-2',
          type: 'DESTROY',
          description: 'Neutralize enemy artillery positions',
          isOptional: false,
          isCompleted: false,
        });
        break;

      case 'LIBERATION':
        objectives.push({
          id: 'obj-1',
          type: 'CAPTURE',
          description: 'Liberate the occupied city center',
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-2',
          type: 'EVACUATE',
          description: 'Evacuate trapped civilians',
          isOptional: false,
          isCompleted: false,
        });
        break;

      case 'HUMANITARIAN':
        objectives.push({
          id: 'obj-1',
          type: 'EVACUATE',
          description: 'Evacuate 100 civilians to safety',
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-2',
          type: 'DEFEND',
          description: 'Protect aid convoy',
          isOptional: false,
          isCompleted: false,
        });
        break;

      case 'COVERT':
        objectives.push({
          id: 'obj-1',
          type: 'DESTROY',
          description: 'Sabotage enemy communications',
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-2',
          type: 'EVACUATE',
          description: 'Extract without detection',
          isOptional: false,
          isCompleted: false,
        });
        break;

      case 'NO_WIN':
        objectives.push({
          id: 'obj-1',
          type: 'SURVIVE',
          description: 'Survive for 10 minutes',
          timeLimit: 600,
          isOptional: false,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-2',
          type: 'DESTROY',
          description: 'Destroy 20 enemy units before falling',
          isOptional: true,
          isCompleted: false,
        });
        objectives.push({
          id: 'obj-3',
          type: 'EVACUATE',
          description: 'Evacuate civilians before position is overrun',
          isOptional: true,
          isCompleted: false,
        });
        break;
    }

    return objectives;
  }
}
