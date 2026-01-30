# Poker Hand Battle

A 1v1 multiplayer card game based on poker hand strength. Two players compete across 4 rounds, each building the best 5-card poker hand from their individual decks.

## Game Rules

### Overview
- Each player has their own standard 52-card deck (shuffled independently)
- The game consists of 4 rounds
- After all rounds, the player with the most total points wins

### Round Flow
1. **Draw Phase**: Each player draws 8 cards from their deck
2. **Discard Phase**: Players may perform up to 3 discard/redraw actions
   - Each action: select up to 5 cards to discard, then draw the same number of new cards
   - Discarded cards are removed from the game (not returned to deck)
3. **Selection Phase**: Each player selects exactly 5 cards to play
   - The remaining 3 cards are discarded (not returned to deck)
4. **Resolution**: Hands are revealed, compared, and points are awarded

### Hand Rankings (Standard Poker)
From lowest to highest:
| Hand | Base Points |
|------|-------------|
| High Card | 1 |
| One Pair | 2 |
| Two Pair | 3 |
| Three of a Kind | 4 |
| Straight | 5 |
| Flush | 6 |
| Full House | 7 |
| Four of a Kind | 8 |
| Straight Flush | 9 |

### Scoring Rules
**Both players score points every round!**

Points = Base Hand Points + Sum of Card Face Values

Card values: A=14, K=13, Q=12, J=11, 10-2=face value

**Example:**
- Player has A♠K♠Q♠J♠9♠ (Straight Flush)
  - Base: 9 points
  - Cards: 14+13+12+11+9 = 59
  - **Total: 68 points**
- Bot has K♥Q♥J♥10♥8♥ (Flush)
  - Base: 6 points
  - Cards: 13+12+11+10+8 = 54
  - **Total: 60 points**

Both players add their points to their total. The winner is determined at the end of the game by who has the most total points.

### Round Winner
Each round shows who "won" (scored more points that round), but both players still receive their calculated points.

### Timer
- Each round has a **1-minute time limit**
- The timer starts when cards are dealt and runs through both discard and selection phases
- If a player doesn't lock in 5 cards before time expires:
  - They receive **0 points** for that round
  - Their opponent (if they locked in) receives their hand's point value
  - If both players time out, both receive 0 points
- The timer is displayed on screen with color warnings (yellow at 10s, red at 5s)

### Special Rules
- **Ace**: Can be high (A-K-Q-J-10) or low (A-2-3-4-5) for straights only
- **Wheel**: A-2-3-4-5 is the lowest straight (5 is the high card)
- **Royal Flush**: Treated as the highest Straight Flush (A-K-Q-J-10)

## Project Structure

```
/
├── shared/          # Shared TypeScript logic
│   └── src/
│       ├── types.ts       # Type definitions
│       ├── deck.ts        # Deck utilities, RNG
│       ├── evaluator.ts   # Poker hand evaluation
│       └── __tests__/     # Unit tests
├── server/          # Node.js WebSocket server
│   └── src/
│       ├── index.ts       # Server entry point
│       ├── GameManager.ts # Game state machine
│       └── bot.ts         # AI bot player
├── client/          # React frontend
│   └── src/
│       ├── App.tsx        # Main UI component
│       ├── useSocket.ts   # Socket.io hook
│       └── index.css      # Styles
└── README.md
```

## Running Locally

### Prerequisites
- Node.js 18+ and npm

### Installation

```bash
# Install shared dependencies and build
cd shared
npm install
npm run build

# Install server dependencies
cd ../server
npm install

# Install client dependencies
cd ../client
npm install
```

### Running

Open three terminal windows:

**Terminal 1 - Server:**
```bash
cd server
npm run dev
```
Server runs on `http://localhost:3001`

**Terminal 2 - Client:**
```bash
cd client
npm run dev
```
Client runs on `http://localhost:5173`

**Terminal 3 - Second player:**
Open `http://localhost:5173` in another browser window

### Playing Against the Bot

For single-player testing, run the bot instead of opening a second browser:

**Terminal 1 - Server:**
```bash
cd server
npm run dev
```

**Terminal 2 - Client:**
```bash
cd client
npm run dev
```

**Terminal 3 - Bot:**
```bash
cd server
npm run bot
```

The bot will:
- Automatically join the game as "PokerBot"
- Evaluate its hand and make intelligent discard decisions
- Select the best 5-card combination
- Reconnect automatically after each game

Bot configuration (via environment variables):
- `BOT_NAME` - Bot's display name (default: "PokerBot")
- `BOT_DELAY` - Delay between actions in ms (default: 1500)
- `SERVER_URL` - Server URL (default: "http://localhost:3001")

Fast bot for quick testing:
```bash
npm run bot:fast  # 500ms delay
```

### Running Tests

```bash
cd shared
npm test
```

## Socket Events

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `joinGame` | `playerName: string` | Join the game lobby |
| `discard` | `cardIndices: number[]` | Discard cards (indices 0-7) |
| `skipDiscard` | - | Skip remaining discards |
| `selectFive` | `cardIndices: number[]` | Select 5 cards to play |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `gameState` | `ClientGameState` | Full game state update |
| `roundResult` | `RoundResult` | Round resolution details |
| `gameOver` | `winnerId, scores` | Game end notification |
| `playerJoined` | `PublicPlayerInfo` | Opponent joined |
| `playerLeft` | `playerId` | Opponent disconnected |
| `error` | `message: string` | Error message |

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Server health check |
| `/reset?seed=N` | POST | Reset game (optional seed for testing) |

## Game State Machine

```
WAITING_FOR_PLAYERS
       │
       ▼ (2 players joined)
  ROUND_DRAW
       │
       ▼ (cards dealt)
 ROUND_DISCARD ◄─────┐
       │             │
       ▼ (0-3x)      │
  (discard/redraw)───┘
       │
       ▼ (all ready)
ROUND_SELECT_FIVE
       │
       ▼ (both locked in)
 ROUND_RESOLVE
       │
       ├──▶ ROUND_DRAW (next round)
       │
       ▼ (round 4 complete)
   GAME_OVER
```

## Design Decisions

### Server Authority
The server is the single source of truth for:
- Deck state and card drawing
- Validating all player actions
- Hand evaluation and scoring
- Game phase transitions

### Deck Management
- Each player's deck is independent (duplicate cards across players allowed)
- Cards drawn/discarded are removed permanently
- Unplayed cards (3 remaining after selection) are discarded

### Deterministic Testing
Pass a seed to the server for reproducible shuffles:
```bash
curl -X POST "http://localhost:3001/reset?seed=12345"
```

## Card Representation

### Internal Format
```typescript
interface Card {
  rank: 2-14,  // 2-10, J=11, Q=12, K=13, A=14
  suit: 'S' | 'H' | 'D' | 'C'  // Spades, Hearts, Diamonds, Clubs
}
```

### Display Format
- Ranks: 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K, A
- Suits: ♠ ♥ ♦ ♣

## Technologies Used

- **Backend**: Node.js, TypeScript, Express, Socket.io
- **Frontend**: React, TypeScript, Vite, Socket.io-client
- **Testing**: Vitest
