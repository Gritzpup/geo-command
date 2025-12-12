import { NationState } from '@geo-command/shared';

/**
 * Initial nation data for the MVP
 * Starting with 5 key nations for testing
 */
export const INITIAL_NATIONS: NationState[] = [
  {
    id: 'US',
    name: 'United States',
    code: 'US',
    capital: 'Washington D.C.',
    government: 'DEMOCRACY',
    leader: 'President',
    resources: {
      oil: 80,
      minerals: 70,
      food: 90,
      money: 100,
      technology: 95,
    },
    military: {
      infantry: 500,
      armor: 200,
      artillery: 150,
      air: 300,
      naval: 250,
      nuclear: 5500,
    },
    stability: 75,
    economy: 90,
    population: 331,
    allies: ['GB', 'FR', 'DE', 'JP', 'KR'],
    enemies: [],
    controlledRegions: ['North America'],
    color: '#3C3B6E',
  },
  {
    id: 'RU',
    name: 'Russia',
    code: 'RU',
    capital: 'Moscow',
    government: 'AUTHORITARIAN',
    leader: 'President',
    resources: {
      oil: 95,
      minerals: 90,
      food: 60,
      money: 50,
      technology: 70,
    },
    military: {
      infantry: 400,
      armor: 300,
      artillery: 250,
      air: 200,
      naval: 150,
      nuclear: 6200,
    },
    stability: 60,
    economy: 55,
    population: 144,
    allies: ['CN', 'IR', 'SY', 'BY'],
    enemies: ['UA'],
    controlledRegions: ['Eastern Europe', 'Northern Asia'],
    color: '#D52B1E',
  },
  {
    id: 'CN',
    name: 'China',
    code: 'CN',
    capital: 'Beijing',
    government: 'AUTHORITARIAN',
    leader: 'President',
    resources: {
      oil: 40,
      minerals: 85,
      food: 75,
      money: 90,
      technology: 85,
    },
    military: {
      infantry: 800,
      armor: 250,
      artillery: 200,
      air: 250,
      naval: 200,
      nuclear: 350,
    },
    stability: 70,
    economy: 85,
    population: 1400,
    allies: ['RU', 'KP', 'PK'],
    enemies: [],
    controlledRegions: ['East Asia'],
    color: '#DE2910',
  },
  {
    id: 'UA',
    name: 'Ukraine',
    code: 'UA',
    capital: 'Kyiv',
    government: 'DEMOCRACY',
    leader: 'President',
    resources: {
      oil: 20,
      minerals: 50,
      food: 80,
      money: 30,
      technology: 50,
    },
    military: {
      infantry: 200,
      armor: 80,
      artillery: 100,
      air: 50,
      naval: 20,
      nuclear: 0,
    },
    stability: 45,
    economy: 35,
    population: 37,
    allies: ['US', 'GB', 'PL', 'DE'],
    enemies: ['RU'],
    controlledRegions: ['Ukraine'],
    color: '#005BBB',
  },
  {
    id: 'IR',
    name: 'Iran',
    code: 'IR',
    capital: 'Tehran',
    government: 'THEOCRACY',
    leader: 'Supreme Leader',
    resources: {
      oil: 90,
      minerals: 60,
      food: 50,
      money: 40,
      technology: 55,
    },
    military: {
      infantry: 300,
      armor: 100,
      artillery: 80,
      air: 80,
      naval: 50,
      nuclear: 0, // Disputed
    },
    stability: 55,
    economy: 45,
    population: 85,
    allies: ['RU', 'SY', 'CN'],
    enemies: ['IL', 'SA'],
    controlledRegions: ['Iran'],
    color: '#239F40',
  },
];

/**
 * Get a nation by ID
 */
export function getNationById(id: string): NationState | undefined {
  return INITIAL_NATIONS.find(n => n.id === id);
}

/**
 * Get all nation IDs
 */
export function getAllNationIds(): string[] {
  return INITIAL_NATIONS.map(n => n.id);
}
