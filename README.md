# Geo-Command

A persistent living-world RTS that simulates global geopolitics 24/7, fed by real-world events. Players can drop into ongoing conflicts as they unfold. The world keeps evolving whether you're playing or not.

## Vision

Imagine Command & Conquer meets the real world. Every day, real geopolitical events shape the game world:
- A missile strike in Ukraine spawns a defensive mission
- Economic sanctions affect nation resources
- Political upheaval creates new conflict zones
- AI commanders fight battles 24/7 - you can join anytime

### Key Features

- **Autonomous World Simulation** - The game runs itself, simulating nations, tensions, and conflicts
- **Real-World Event Integration** - GDELT, ACLED, and news APIs feed real events into the game
- **AI-Generated Missions** - Claude/OpenAI creates narrative briefings from actual events
- **No-Win Scenarios** - Some conflicts reflect reality - survival is the only victory
- **Drop-In Battles** - Join ongoing AI battles or watch them unfold
- **Steam Release** - Built with Godot 4 for Steam distribution

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      GODOT 4 CLIENT                             │
│         World Map  │  Battle Mode  │  Mission Briefings         │
└────────────────────────────┬────────────────────────────────────┘
                             │ WebSocket
┌────────────────────────────┴────────────────────────────────────┐
│                    GAME SERVER (Node.js)                        │
│       Player sessions, battle instances, world state sync       │
└────────────────────────────┬────────────────────────────────────┘
                             │
┌────────────────────────────┴────────────────────────────────────┐
│                  WORLD SIMULATION ENGINE                        │
│     Autonomous 24/7 simulation of nations and conflicts         │
└────────────────────────────┬────────────────────────────────────┘
                             │
      ┌──────────────────────┼──────────────────────┐
      │                      │                      │
┌─────┴─────┐      ┌─────────┴─────────┐      ┌─────┴─────┐
│  EVENT    │      │    MISSION        │      │   REDIS   │
│ INGESTION │      │   GENERATOR       │      │  (State)  │
│  Service  │      │    Service        │      │           │
└───────────┘      └───────────────────┘      └───────────┘
```

## Services

| Service | Port | Description |
|---------|------|-------------|
| game-server | 4850 | WebSocket server for game clients |
| world-engine | 4851 | World simulation engine |
| event-ingestion | 4852 | Real-world event fetcher |
| mission-generator | 4853 | AI mission narrative generator |
| redis | 6379 | State persistence |

## Getting Started

### Prerequisites

- Node.js 18+
- Redis
- Godot 4.3
- Tilt (optional, for service orchestration)

### Installation

```bash
# Clone the repository
cd /home/ubuntubox/Documents/Github/geo-command

# Install all dependencies
npm install

# Start services with Tilt (from parent directory)
cd ..
tilt up geo-command

# Or start manually
npm run dev
```

### Environment Variables

Copy `.env.example` to `.env` in each service directory:

```bash
# event-ingestion/.env
GDELT_API_URL=https://api.gdeltproject.org/api/v2/doc/doc
NEWS_API_KEY=your_key_here

# mission-generator/.env
ANTHROPIC_API_KEY=your_key_here
# or
OPENAI_API_KEY=your_key_here

# game-server/.env
REDIS_URL=redis://localhost:6379
WS_PORT=4850
```

## Development

### Project Structure

```
geo-command/
├── services/
│   ├── event-ingestion/    # Fetches real-world events
│   ├── world-engine/       # Simulates the world
│   ├── game-server/        # Handles multiplayer
│   └── mission-generator/  # AI narrative generation
├── game/                   # Godot 4 client
├── shared/                 # Shared TypeScript types
└── docs/                   # Documentation
```

### Running Individual Services

```bash
# Event Ingestion
cd services/event-ingestion && npm run dev

# World Engine
cd services/world-engine && npm run dev

# Game Server
cd services/game-server && npm run dev

# Mission Generator
cd services/mission-generator && npm run dev
```

### Running the Godot Client

```bash
godot --path game/
```

## Data Sources

| Source | Type | Cost | Description |
|--------|------|------|-------------|
| [GDELT](https://www.gdeltproject.org/) | Events | Free | Global event database |
| [ACLED](https://acleddata.com/) | Conflicts | Free* | Armed conflict data |
| [NewsAPI](https://newsapi.org/) | Headlines | Free tier | News headlines |

*Free for researchers and non-commercial use

## Roadmap

- [x] Phase 1: Foundation (MVP)
  - [x] Project scaffolding
  - [ ] Event ingestion from GDELT
  - [ ] Basic world simulation (5 nations)
  - [ ] Godot world map
  - [ ] WebSocket connectivity

- [ ] Phase 2: Battles
  - [ ] Tactical RTS combat
  - [ ] AI commander
  - [ ] Join ongoing battles

- [ ] Phase 3: Missions & Narrative
  - [ ] AI mission generator
  - [ ] Mission briefings
  - [ ] No-win scenario detection

- [ ] Phase 4: Polish
  - [ ] Player accounts
  - [ ] Leaderboards
  - [ ] Sound & music

- [ ] Phase 5: Steam Release
  - [ ] Steam SDK integration
  - [ ] Achievements
  - [ ] Store page

## License

TBD

## Contributing

This project is in early development. Contributions welcome after initial architecture is stable.
