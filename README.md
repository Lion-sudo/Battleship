# Battleship - 10×10

> A server-authoritative Battleship game. Play against one of two AI opponents, or duel a
> friend in a real-time private room. All rules live on the server — the browser only ever
> renders the redacted state it receives.

## Live demo

<!-- TODO: replace with your deployed URLs (Vercel client + Render server) -->

**Play it here:** https://battleship-lion.vercel.app/

## Features

- **Two AI opponents** — a relaxed *Random* shooter and a challenging *Smart* hunter that
  chases damaged ships and aims where the surviving fleet is most likely to fit.
- **Real-time multiplayer** — private two-player rooms with five-character codes, rematch
  support, and automatic reconnection after a dropped tab (30-second grace window).
- **Cheat-proof by design** — the client never receives the opponent's fleet. An afloat
  ship is indistinguishable from water; its coordinates are only revealed once it sinks.
- **Server-driven clocks** — 10-second turns (a random shot is fired for the idle side), a
  60-second placement phase (unplaced fleets are auto-placed), and stale-room garbage
  collection.
- **Abuse-resistant** — room codes from an alphabet without `0/O/1/I/L`, per-IP rate limits
  on room creation and failed joins, TTL cleanup for abandoned rooms.
- **Polished, accessible UI** — light/dark themes, sound effects, screen-reader-friendly
  status regions, and touch-friendly fleet placement (press `R` or hold the board to rotate).

## Tech stack

| Part      | Tech                                          |
| --------- | --------------------------------------------- |
| Frontend  | Vite + React 19 + TypeScript                  |
| Backend   | Node + Express + Socket.IO + TypeScript       |
| Testing   | Vitest (+ React Testing Library on the client)|
| Deployment| Vercel (client) + Render (server)             |

## Getting started

Requirements: **Node 20+** and **npm 10+**.

```bash
npm install
npm run dev
```

- Client: http://localhost:5173
- Server: http://localhost:4000 (health check at `/health`)

`npm run dev` starts both workspaces at once. To run them separately:

```bash
npm run dev:server
npm run dev:client
```

### Configuration

Copy the example env files if you need to change the defaults:

```bash
cp client/.env.example client/.env
cp server/.env.example server/.env
```

| File          | Variable          | Default                 | Purpose                                    |
| ------------- | ----------------- | ----------------------- | ------------------------------------------ |
| `client/.env` | `VITE_SERVER_URL` | `http://localhost:4000` | Where the client finds the game server     |
| `server/.env` | `PORT`            | `4000`                  | HTTP/WebSocket port                        |
| `server/.env` | `CLIENT_ORIGIN`   | `http://localhost:5173` | Allowed CORS origin(s), comma-separated    |

The server reads `process.env` directly; on Render, set the variables in the dashboard
instead.

### Scripts

| Command              | What it does                                    |
| -------------------- | ----------------------------------------------- |
| `npm run dev`        | Start server + client together                  |
| `npm run build`      | Type-check and build both workspaces            |
| `npm run typecheck`  | Strict TypeScript across both workspaces        |
| `npm test`           | Vitest suites for the server, then the client   |
| `npm start`          | Run the built server (`server/dist`)            |

## How to play

- The board is 10×10, labelled A–J / 1–10.
- Fleet: Carrier (5), Battleship (4), Cruiser (3), Submarine (3), Destroyer (2) — 17 cells
  in total.
- Place your fleet largest-first. Ships run horizontally or vertically, must stay inside
  the board and never overlap. Press `R` (or hold the board on touch devices) to rotate,
  click a placed ship to move it again, then confirm with **Ready**.
- Turns alternate: fire one shot, then the enemy fires back. A 10-second clock runs on
  every turn; if it expires, a random shot is fired for the idle side so the game never
  stalls.
- The first side to sink the entire opposing fleet wins.

### Multiplayer rooms

1. One player creates a room and shares the five-character code.
2. The opponent joins; both get 60 seconds to place their fleets (unplaced ships are
   auto-placed when the clock runs out).
3. The battle starts as soon as both fleets are in. Turns are limited to 10 seconds,
   enforced by the server.
4. After the game either player can request a **rematch** — it starts once both have voted.

Room lifetimes, all enforced server-side:

| Timer                 | Duration                                            |
| --------------------- | --------------------------------------------------- |
| Waiting for opponent  | 2 minutes, then the room is released                |
| Fleet placement       | 60 seconds, then auto-place                         |
| Turn clock            | 10 seconds, then a random shot is fired             |
| Disconnect grace      | 30 seconds to reconnect and reclaim your seat       |
| Finished room         | Closes 60 seconds after the game ends               |

A reload within the 30-second grace window puts you straight back into your room — same
seat, same board, same turn. If the stored identity is lost, re-entering the room code
while the grace window is open also reclaims the seat.

## The opponents

- **Random AI** — fires at any untried cell, uniformly at random.
- **Smart AI** — plays fair: it only ever uses the results of its own shots, never the
  player's hidden fleet. It extends the line of hits on a damaged ship before hunting
  again, and when hunting it weights cells by how many placements of the surviving ships
  still fit through them, restricted to a parity grid so no ship can be skipped. That
  favours the open middle of the board without ever firing the same pattern twice.

## Architecture

The guiding rule: **the server owns the game, the client renders it.**

- The browser sends intents (`fire at D4`, `submit this fleet`); the server validates the
  turn, coordinates and repeats before applying anything.
- Every client receives a *redacted* view built for its seat: its own board in full, the
  opponent board reduced to `unknown / miss / hit / sunk`, and opponent ship cells only
  after a ship has sunk.
- All timers (turn, placement, disconnect grace, room TTL) live on the server; clients
  just render countdowns from server epoch timestamps.
- Game and room state are in-memory. Running more than one server instance would need
  Redis plus the Socket.IO Redis adapter.

### Project layout

```
battleship/
├── client/                      # Vite + React UI
│   ├── public/sfx/              # bundled sound effects
│   └── src/
│       ├── components/          # Board, Placement, TurnTimer, MultiplayerLobby/Game, …
│       ├── multiplayer/         # room-view types + room-code helpers (mirrors the server)
│       ├── App.tsx              # screen router: menu → mode / room → battle
│       ├── useGame.ts           # single-player socket connection + actions
│       ├── useMultiplayer.ts    # rooms: create, join, reconnect, fire, rematch
│       ├── useGameSounds.ts     # click + shot-effect sound triggers
│       ├── useCountdown.ts      # smooth countdowns from server deadlines
│       ├── placement.ts         # placement geometry shared by the UI
│       ├── sound.ts             # SFX playback + mute preference
│       ├── theme.ts             # light/dark resolution + persistence
│       └── types.ts             # public game state (mirrors the server)
└── server/
    ├── src/
    │   ├── game/                # the rules: board.ts, game.ts, ai.ts, types.ts
    │   ├── multiplayer/         # roomManager.ts, socket.ts, codes.ts, rateLimiter.ts, types.ts
    │   └── index.ts             # HTTP + Socket.IO wiring, health check, turn timers
    └── test/                    # unit + integration tests over real sockets
```

## Socket.IO API

### Single player

| Event               | Direction       | Payload                              | Result                                        |
| ------------------- | --------------- | ------------------------------------ | --------------------------------------------- |
| `game:create`       | client → server | `{ aiKind?: 'random' \| 'smart' }`   | ack `{ ok, state }` with `aiKind` echoed back |
| `game:place-fleet`  | client → server | `{ gameId, ships: ShipPlacement[] }` | ack `{ ok, state }`, game enters `playing`    |
| `game:fire`         | client → server | `{ gameId, row, col }`               | ack `{ ok, state }` with the player's shot    |
| `game:quit`         | client → server | `{ gameId }`                         | no reply; drops the game and its timers       |
| `game:update`       | server → client | full `GameState`                     | pushed ~700 ms later with the AI's reply      |

A game belongs to the socket that created it and is discarded when the player quits or
disconnects.

### Multiplayer

| Event              | Direction       | Payload                                       | Result                                          |
| ------------------ | --------------- | --------------------------------------------- | ----------------------------------------------- |
| `create_room`      | client → server | —                                             | ack `{ ok, roomCode, playerId }`                |
| `join_room`        | client → server | `{ roomCode }`                                | ack `{ success, roomCode?, playerId? }`         |
| `reconnect_room`   | client → server | `{ roomCode, playerId }`                      | ack; restores the seat within the grace window  |
| `submit_board`     | client → server | `{ ships: ShipPlacement[] }`                  | ack `{ ok }`                                    |
| `fire_shot`        | client → server | `{ roomCode, x, y }` (`x` = column, `y` = row)| ack `{ ok }`                                    |
| `leave_room`       | client → server | —                                             | closes the room and notifies the opponent       |
| `rematch`          | client → server | —                                             | ack `{ ok }`; starts once both players voted    |
| `get_public_stats` | client → server | —                                             | ack `{ activeRooms }`                           |
| `room_update`      | server → client | per-player `RoomView`                         | pushed on every room change                     |
| `turn_timer`       | server → client | `{ endsAt, turn }`                            | pushed with every room update                   |
| `room_closed`      | server → client | `{ message }`                                 | the room was destroyed                          |
| `public_stats`     | server → client | `{ activeRooms }`                             | broadcast every 10 s                            |

`ShipPlacement` is `{ name, row, col, orientation }`, where `orientation` is
`'horizontal' | 'vertical'` and `row`/`col` anchor the ship's top-most/left-most cell.
The server validates the whole fleet: every ship exactly once, all cells in bounds, no
overlaps.

## Testing

```bash
npm test           # server suites, then client suites
npm run typecheck  # strict TS across both workspaces
```

| Area         | Where                                         | Covers                                                                       |
| ------------ | --------------------------------------------- | ---------------------------------------------------------------------------- |
| Room codes   | `server/test/codes.test.ts`                   | alphabet, uniqueness, malformed input                                        |
| Room manager | `server/test/roomManager.test.ts`             | lifecycle, turns, victory, rematch, GC, disconnect grace, information hiding |
| Socket API   | `server/test/multiplayer.integration.test.ts` | real two-client flows: rate limits, timers, masked payloads, reconnects      |
| Client       | `client/src/components/*.test.tsx`            | lobby validation, turn-timer ring, multiplayer game flow                     |

`TESTING.md` has the full suite list plus a manual QA checklist (the "cheat test" for
information hiding, the "reaper test" for garbage collection, reconnects, rate limits
and more).

## Deployment

### Backend on Render

A `render.yaml` blueprint is included — create a **Blueprint** from the repo, or set up a
Web Service manually:

- **Build command:** `npm ci && npm run build -w server`
- **Start command:** `npm start -w server`
- **Health check path:** `/health`
- **Env:** `CLIENT_ORIGIN=https://<your-vercel-domain>`

Render provides `PORT` automatically; the server binds to it.

### Frontend on Vercel

- **Root directory:** `client`
- **Framework preset:** Vite
- **Build command:** `npm run build`, output directory `dist`
- **Env:** `VITE_SERVER_URL=https://<your-render-service>.onrender.com`

Socket.IO uses WebSockets, which the default Render setup supports. After the first
deploy, add the final Vercel domain to the server's `CLIENT_ORIGIN` (comma-separate
multiple domains, e.g. preview and production).

## Contributing

Issues and pull requests are welcome! For anything larger, open an issue first so we can
discuss the approach. `npm test` and `npm run typecheck` should pass before opening a PR.

## License

Released under the [MIT License](LICENSE).
