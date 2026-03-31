# Multiplayer Tic-Tac-Toe with Nakama

A production-ready real-time multiplayer Tic-Tac-Toe game built with **server-authoritative game logic** using [Nakama](https://heroiclabs.com/nakama/), React/TypeScript frontend, and Docker infrastructure.

## Key Features Built
- **Robust Authentication**: Email/Password authentication flow that maps Usernames globally.
- **Server-Authoritative Gameplay**: All game logic runs synchronously on the Nakama server. Clients only send move intents; the server validates, applies, prevents cheating, and broadcasts State.
- **Global Competitive Leaderboard**: Custom Nakama Storage engine intercepting Match Ends to score Win/Loss/Draws and broadcast competitive server-side points.
- **Real-Time Rematch Engine (Board Rewind)**: Instead of costly Lobby re-queuing, players vote to "Play Again", dynamically sending custom OpCodes to instantly wipe the board and swap markers securely over the live socket.
- **Premium UI/UX**: Designed with striking "glassmorphism", modern tailwind variables, modal popups, and turn-pulsing animations.

## Architecture

```
Browser Tab 1 ──WebSocket──┐
                            ├──► Nakama Server (Game Logic) ──► PostgreSQL
Browser Tab 2 ──WebSocket──┘
```

---

## Quick Start

### Prerequisites
- **Docker** & **Docker Compose** installed
- **Node.js 18+** installed
- Ports `7349`, `7350`, `7351`, `5432` available

### 1. Start the Backend

```bash
cd /path/to/tictactoe-nakama

# Start Nakama + PostgreSQL
docker-compose up -d

# Wait ~15 seconds for services to be healthy
docker-compose logs -f nakama
# Look for: "server started"
```

**Services:**
| Service | URL |
|---------|-----|
| Nakama API (WebSocket) | `http://localhost:7350` |
| Nakama Console | `http://localhost:7349` (admin/password) |
| PostgreSQL | `localhost:5432` |

### 2. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at **http://localhost:5173**

---

## How to Play

### Method 1: Private Room
1. Open **Tab 1** → click **"+ Create Private Room"**
2. Copy the Match ID shown
3. Open **Tab 2** → paste Match ID → click **"Join Room →"**
4. Both tabs now see the board. Take turns clicking cells!

### Method 2: Quick Match (Auto)
1. Open **Tab 1** → click **"⚡ Quick Match"**
2. Open **Tab 2** → click **"⚡ Quick Match"**
3. Both players are auto-matched into the same room!

---

## Game Rules & Match Flow

- 3×3 grid, two players (X and O)
- First player to join gets **X**, second gets **O**. **X always goes first**.
- **30-second turn timer** — timeout = opponent automatically wins.
- **Win/Loss/Draw recorded instantly**: Winner gets +3 Pts, Draw gets +1 Pt. Data flows securely through `tictactoe_stats` to the Global Leaderboard `tictactoe_global`.
- **Play Again Button**: After a finish, Vote to Play Again. If both agree, the server rewinds the board and dynamically flips markers so the previous loser gets to go first fairly! 

---

## API / Socket Flow

### Authentication
```
Client → POST /v2/account/authenticate/email
       ← { token, refresh_token, user_id, username }
```

### WebSocket Connection
```
Client → WS /ws?token=<session_token>&status=true
       ← Connected
```

### Make Move (WebSocket)
```
Client → MatchData { op_code: 2, data: { position: 0-8 } }
Server validates → broadcasts STATE_UPDATE (opCode: 1) to all players
       OR broadcasts GAME_OVER (opCode: 4) on win/draw
       OR sends ERROR (opCode: 5) back to sender on invalid move
```

### Request Rematch (WebSocket)
```
Client → MatchData { op_code: 6 }
Server validates → broadcasts STATE_UPDATE with playAgainRequests
       OR instantly restabilizes board if both players voted for rematch
```

### Registered OpCodes
| Code | Name | Direction |
|------|------|-----------|
| 1 | STATE_UPDATE | Server → Clients |
| 2 | MAKE_MOVE | Client → Server |
| 4 | GAME_OVER | Server → Clients |
| 5 | ERROR | Server → Sender |
| 6 | PLAY_AGAIN_REQUEST | Client → Server |
| 7 | PLAY_AGAIN_REJECT | Client → Server |

---

## Project Structure

```
tictactoe-nakama/
├── docker-compose.yml          # Nakama + PostgreSQL
├── README.md
├── nakama/
│   ├── local.yml               # Nakama server config  
│   └── data/
│       └── modules/
│           └── tictactoe.js    # Server game logic + Stats Engine
└── frontend/                   # Vite React TypeScript app
    ├── .env                    # Environment variables
    ├── src/
    │   ├── lib/nakama.ts       # Nakama client singleton (Auth, Sessions)
    │   ├── types/game.ts       # Shared types and OpCodes
    │   ├── hooks/
    │   │   ├── useGame.ts      # Game state + socket management + Rematch
    │   │   └── useLeaderboard.ts
    │   ├── components/
    │   │   ├── Board.tsx       # 3x3 game board
    │   │   ├── GameStatus.tsx  # Status bar + timer
    │   │   ├── Lobby.tsx       # Create/Join/Auto-match
    │   │   └── Leaderboard.tsx # Top 10 players UI
    │   ├── pages/GamePage.tsx
    │   └── App.tsx
    └── ...
```

---

## Deployment Options

**DigitalOcean Droplet / AWS EC2** (recommended for simplicity):
```bash
# Clone the repository
git clone <your-repo>
cd tictactoe-nakama

# Edit docker-compose.yml with production secure passwords
docker-compose up -d

# Serve frontend via nginx
cd frontend && npm run build
# Route dist/ to nginx root, ensuring VITE_NAKAMA_HOST targets the IP.
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + TypeScript + Vite |
| Styling | TailwindCSS + Custom CSS Glassmorphism |
| Real-time | Nakama JS Client (WebSocket) |
| Backend | Nakama 3.23 (JS Runtime / Goja) |
| Database | PostgreSQL 14 (Storage + Leaderboard Index) |
| Infrastructure | Docker + Docker Compose |
