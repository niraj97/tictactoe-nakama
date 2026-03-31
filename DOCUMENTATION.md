# Comprehensive Project Documentation

Welcome to the Multiplayer Tic-Tac-Toe project. This document is designed to teach anyone—even developers completely unfamiliar with our backend stack—exactly how this application scales, functions, and is deployed.

---

## 1. What is Nakama and Why Are We Using It?

### The Core Concept
[Nakama](https://heroiclabs.com/nakama/) is a vastly popular open-source, distributed server designed specifically for building real-time multiplayer games and apps. Rather than forcing you to build User Accounts, WebSockets, Matchmaking, and Leaderboards from scratch using raw Express/Node.js, Nakama gives you all of these features out of the box natively.

In this project, Nakama acts as our **Authoritative Backend**.
- **"Authoritative"** means the server is the single source of truth. 
- The React Frontend **cannot** decide who wins the game. It simply tells the server "I clicked the middle square."
- Nakama validates the move, verifies it's that player's turn, updates the board, and then broadcasts the *official* state back to all connected clients.
- This entirely prevents cheating.

Nakama is built in Go (Golang) for incredible performance, but it allows us to write our custom game logic in Javascript (via its Goja engine) in `tictactoe.js`.

---

## 2. Platform Architecture

The platform is split into two completely decoupled layers:

1. **The Backend (`nakama/`)**: A Dockerized ecosystem running Nakama and a PostgreSQL database. It listens for API requests and WebSocket connections on ports `7350` and `7349`.
2. **The Frontend (`frontend/`)**: A React Single Page Application (SPA) built with TypeScript and Vite. It serves the UI and maintains a stateful WebSocket connection to the backend.

---

## 3. Major Backend Functionality (`tictactoe.js`)

All custom backend logic lives inside `nakama/data/modules/tictactoe.js`. When Nakama boots up, it reads this file to learn how to run Tic-Tac-Toe.

### 3.1. Initialization (`InitModule`)
When the server starts, it calls `InitModule`. Here we:
1. Register our Custom RPC (Remote Procedure Call) endpoints so the frontend can trigger them.
2. Register the `tictactoe` Match Handler (which dictates how a game is played).
3. Create a global Leaderboard named `tictactoe_global`.

### 3.2. Match Lifecycle Functions
Nakama's multiplayer revolves around Matches. Our handlers dictate the match lifecycle:
- **`matchInit`**: Creates the empty 3x3 array board and sets `status = 'waiting'`.
- **`matchJoin`**: Intercepts when a player connects. Assigns 'X' to the first player, 'O' to the second, and transitions to `status = 'playing'`.
- **`matchLoop`**: This is the heart of the game. It ticks 5 times a second. It processes incoming messages (moves or play-again requests), checks for timeouts, validates moves, and broadcasts `STATE_UPDATE` messages back down the pipes.
- **`matchLeave`**: Handles unexpected disconnects, instantly defaulting a win to the remaining player.

### 3.3. The Storage & Stats Engine
When a match ends, the server processes the results using Nakama's **Storage Engine** (`nk.storageWrite`).
- It grabs the user's previous stats from the `tictactoe_stats` collection.
- It increments their `wins`, `losses`, or `draws`.

### 3.4. The Leaderboard Engine
After updating the stats, the server calculates a competitive points score:
`Score = (Wins * 3) + (Draws * 1)`
It then writes this Score to the `tictactoe_global` leaderboard, injecting the raw Win/Loss/Draw numbers as a custom `metadata` payload so the frontend can display them beautifully.

---

## 4. Major Frontend Functionality

The frontend lives in the `frontend/` directory and orchestrates the user experience securely.

### 4.1. Core Utilities
- **`lib/nakama.ts`**: The central Nakama Client wrapper. Handles initializing the `@heroiclabs/nakama-js` library.
  - Manages `session.token` persistence in `localStorage`.
  - Exposes `loginUser()`, `restoreSession()`, and `connectSocket()`.

### 4.2. React Hooks
- **`useGame.ts`**: The incredibly important hook that connects to a specific Match ID.
  - Listen for the `onmatchdata` socket event.
  - Translates binary server byte arrays back into JSON `GameState` objects that React can render.
  - Exposes `makeMove()`, `requestPlayAgain()`, and `rejectPlayAgain()`.
- **`useLeaderboard.ts`**: Calls a server RPC to fetch the top 10 players and parses their `metadata`.

### 4.3. Views & Layouts
- **`Lobby.tsx`**: Uses the `create_match` RPC to generate Private Rooms, or the `quick_match` RPC to utilize the Nakama Matchmaker to pair random players globally.
- **`GamePage.tsx`**: Renders the dynamic Game Board and Status Bar. Handles the complex "Rematch Popup" states when users vote to "Play Again" without disconnecting.
- **`Leaderboard.tsx`**: Maps the server records to a glassmorphism table, highlighting Win/Loss ratios.

---

## 5. API & Socket Network Documentation

Nakama exposes both REST endpoints and a WebSocket layer. The Frontend utilizes both.

### REST Endpoints (HTTP)
*Base URL: `http://localhost:7350`*

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/v2/account/authenticate/email` | `POST` | Exchanges a Username/Password for a JWT Session Token. |
| `/v2/rpc/create_match` | `POST` | Custom RPC. Server forcefully creates a match instance and returns the UUID. |
| `/v2/rpc/quick_match` | `POST` | Custom RPC. Puts the user in the Matchmaker pool. Returns a Match ID when organically paired with another waiting user. |
| `/v2/rpc/get_leaderboard` | `POST` | Custom RPC. Returns the top 10 array of `tictactoe_global` with attached `metadata` stats. |

### Real-time WebSocket Protocol
*Base URL: `ws://localhost:7350/ws`*

Once connected to a match, the clients and server communicate strictly via numeric `OpCodes` (Operation Codes). This minimizes bandwidth.

#### The OpCode Registry
| Code | Constant | Flow | Payload Description |
|---|---|---|---|
| **1** | `STATE_UPDATE` | Server → Client | The full game state (Board, Turn, Status). Broadcast after every valid move. |
| **2** | `MAKE_MOVE` | Client → Server | The intent payload: `{ position: 0-8 }`. |
| **4** | `GAME_OVER` | Server → Client | Final broadcast containing winner data. Triggers the UI to display "Play Again". |
| **5** | `ERROR` | Server → Client | Sent if a user tries an illegal move or if an opponent declines a rematch. |
| **6** | `PLAY_AGAIN_REQUEST` | Client → Server | Sent when a client hits "Play Again". |
| **7** | `PLAY_AGAIN_REJECT` | Client → Server | Sent if a client clicks "No" on the rematch modal. |

---

## 6. How To Deploy This Architecture

### Phase A: Development (Local)
For local development, we use Docker Compose because Nakama requires a PostgreSQL database to operate.

1. `docker-compose up -d` in the root folder starts PostgreSQL and the Nakama binary. Nakama automatically loads `tictactoe.js`.
2. `cd frontend && npm run dev` starts the Vite HMR server on port `5173`.
3. The frontend `.env` points to `localhost` with SSL set to `false`.

### Phase B: Production Deployment (e.g., DigitalOcean Droplet, AWS EC2)

Deploying to production requires hardening security and adding an SSL Proxy (like Nginx) because modern browsers will outright block WebSockets (`ws://`) if the page is loaded over HTTPS. You must use Secure WebSockets (`wss://`).

**Step 1. Server Provisioning**
Rent a standard Linux VPS (Ubuntu 22.04 recommendation). Ensure ports `80` (HTTP), `443` (HTTPS), and `7350` (Nakama API) are open on your firewall.

**Step 2. Setup Nakama Backend**
1. Clone the repository on the server.
2. Edit `docker-compose.yml`:
   - Enforce a strong password for `POSTGRES_PASSWORD`.
   - Update Nakama's command from `--socket.server_key "defaultkey"` to a highly secure random 32-character string. *If a hacker guesses your server key, they can run arbitrary DB commands!*
   - Change the Nakama `--console.password` to lock out the admin dashboard.
3. Run `docker-compose up -d`.

**Step 3. Configuring Nginx & SSL**
Nakama runs strictly on port `7350`. For production, you want a domain like `api.yourgame.com` pointing to that port securely.
1. Install Nginx and Certbot.
2. Set up an Nginx reverse proxy block listening on port 80/443 pointing to `localhost:7350`. Ensure the Nginx block includes standard WebSocket upgrade headers (`Upgrade $http_upgrade` and `Connection "Upgrade"`).
3. Run `certbot` to generate free Let's Encrypt SSL certificates.

**Step 4. Deploying the React Frontend**
1. On your local machine, open `frontend/.env.production`.
2. Update the environment bindings:
   ```env
   VITE_NAKAMA_HOST=api.yourgame.com
   VITE_NAKAMA_PORT=443
   VITE_SERVER_KEY=your_secure_32_character_string_from_step_2
   VITE_USE_SSL=true
   ```
3. Run `npm run build`. This bundles the React app into static HTML/JS/CSS files inside the `frontend/dist/` directory.
4. Upload the `/dist` folder to your Server (or host it easily on Vercel, Netlify, or AWS S3). If hosting on the server, create a second Nginx block serving `index.html` on `app.yourgame.com`.

### Production Wrap Up
When a user visits your app, the frontend static assets will be served instantly. The React application will then initialize the Nakama Client using the `VITE_SERVER_KEY` and broker a secure `wss://api.yourgame.com/ws` connection. The architecture is fully horizontally scalable, meaning if the game goes viral, you simply stand up more Nakama Docker nodes behind a classic Load Balancer!
