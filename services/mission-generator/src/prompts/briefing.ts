/**
 * Prompt templates for AI mission generation
 */

export const BRIEFING_PROMPT = `You are a military intelligence officer creating mission briefings for a strategy game based on real-world events.

Create a compelling, dramatic mission briefing based on this real-world event:

EVENT: {EVENT_HEADLINE}
TYPE: {EVENT_TYPE}
LOCATION: {LOCATION}
INVOLVED PARTIES: {ACTORS}
MISSION TYPE: {MISSION_TYPE}
NO-WIN SCENARIO: {IS_NO_WIN}
{CONFLICT_CONTEXT}

Generate a JSON response with:
1. "title" - A dramatic operation name (e.g., "Operation Iron Shield: Kharkiv")
2. "briefing" - A 2-3 paragraph military briefing that:
   - Sets the scene dramatically
   - Explains the strategic importance
   - Describes the enemy situation
   - States the mission objective clearly
   - If NO_WIN, emphasizes the desperate nature and that survival IS victory

Keep it professional military tone but engaging. Reference the real-world context subtly.

Respond ONLY with valid JSON:
{
  "title": "Operation Name: Location",
  "briefing": "Full briefing text here..."
}`;

export const SCENARIO_PROMPT = `You are designing a "what-if" geopolitical scenario for a strategy game.

Based on current tensions between {NATION_A} and {NATION_B}:
- Current tension level: {TENSION_LEVEL}/100
- Recent events: {RECENT_EVENTS}

Generate a plausible future scenario that could occur if tensions escalate.

Include:
1. Triggering event
2. Initial military situation
3. Stakes and objectives for both sides
4. Potential outcomes

Keep it realistic but dramatic. This is for entertainment, not prediction.

Respond in JSON format:
{
  "scenario_name": "Name of the scenario",
  "trigger": "What caused the escalation",
  "situation": "Military and political situation",
  "objectives": {
    "side_a": "What they want to achieve",
    "side_b": "What they want to achieve"
  },
  "stakes": "What's at stake globally"
}`;

export const NO_WIN_PROMPT = `Create a "last stand" mission briefing for an asymmetric conflict where the player's side is heavily outmatched.

SITUATION: {SITUATION}
DEFENDER: {DEFENDER_NATION}
ATTACKER: {ATTACKER_NATION}
FORCE RATIO: {FORCE_RATIO}

This should capture the desperate heroism of real-world situations like:
- The defense of Kyiv in early 2022
- The Warsaw Uprising
- The Battle of Thermopylae

Emphasize:
- The overwhelming odds
- The importance of buying time
- That every minute matters
- Survival and resistance as victory

Tone: Somber but defiant. No false hope, but dignity in resistance.

JSON response:
{
  "title": "Operation name",
  "briefing": "The briefing text"
}`;
