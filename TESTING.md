# Battleship — Testing Guide

Two kinds of checks live here:

1. **Automated tests** (run these first — they are fast and cover the server logic).
2. **Manual QA checklist** for the parts that only a second browser and a DevTools
   panel can prove.

## Running the automated suite

```bash
npm install
npm test          # server (Vitest + socket.io-client) then client (Vitest + RTL)
npm run typecheck # strict TypeScript for both workspaces
```

Individual workspaces:

```bash
npm run test -w server
npm run test -w client
```

What is covered:

| Suite | File | Covers |
| --- | --- | --- |
| Room codes | `server/test/codes.test.ts` | 5-character codes, unique allocation, no `0/O/1/I/L`, malformed input rejected |
| Room manager | `server/test/roomManager.test.ts` | `WAITING -> PLACING -> PLAYING -> FINISHED`, turn enforcement, victory, rematch, placement auto-place, GC windows, disconnect grace, information hiding |
| Socket API | `server/test/multiplayer.integration.test.ts` | real two-client flows: rate limits, turn errors, 10s auto-fire, stale-room sweep, masked wire payloads, disconnect + reconnect |
| Lobby | `client/src/components/MultiplayerLobby.test.tsx` | valid code enables Join, ambiguous/short codes show an error and block Join, waiting state shows code + copy |
| Turn timer | `client/src/components/TurnTimer.test.tsx` | ring renders a 10s deadline, counts down, turns urgent at 3s |
| Multiplayer game | `client/src/components/MultiplayerGame.test.tsx` | finished-room status (Victory/Defeat), room-closing countdown, rematch states (request → waiting → accept), opponent disconnect in a finished room hides the rematch button and keeps the original cleanup deadline, sunk-ship banner and hull animation on both boards |

The room manager accepts injectable `timings` (`placementMs`, `turnMs`,
`waitingTtlMs`, `finishedTtlMs`, `disconnectGraceMs`) so unit tests use fake
timers and socket tests use sub-second clocks instead of waiting real minutes.

---

## Manual QA checklist

Start both tiers before the manual pass:

```bash
npm run dev        # server :4000, client :5173
```

Open two **different browser profiles** (or a normal window + a private window)
so each has its own socket and session storage. Call them **Player A** and
**Player B**.

### 1. Happy path (create / join / place / play)

- [ ] On the main menu, **Active rooms** shows a number and a **Multiplayer** button.
- [ ] Player A: Multiplayer → Create room. A five-character code appears with a
      **Copy to clipboard** button and a countdown starting near `2:00`.
- [ ] Click **Copy to clipboard**, paste it somewhere — it matches the code shown.
- [ ] Player B: Multiplayer → enter the code → Join room. Both players land on
      the placement screen.
- [ ] Both players see a **60-second** placement countdown.
- [ ] Player A places the whole fleet and confirms. The screen shows
      **Waiting for opponent** while Player B is still placing.
- [ ] Player B places and confirms. Both move to the game screen at the same
      moment, and neither board shows the other's ship positions.
- [ ] Firing alternates: after Player A fires, A's board is read-only until B fires.
- [ ] Sinking any ship briefly sinks its hull on that board and shows a **"You
      sank the Carrier!"** banner; when the opponent sinks one of yours, your own
      hull sinks and the banner names it too.
- [ ] Sinking the last enemy ship ends the game for both: A sees **Victory**, B
      sees **Defeat**.
- [ ] **Play again** from either player returns **both** to the placement screen
      with empty boards.

### 2. The Reaper Test (stale room garbage collection)

Goal: an unjoined room is reaped after 2 minutes.

- [ ] Player A creates a room, notes the code.
- [ ] Watch the room through the health endpoint below (the server only logs its
      startup lines, so `/health` is the reliable signal).
- [ ] Close Player A's tab (or leave it idle) and wait **just over 2 minutes**
      (the collector runs every 5 seconds, so allow up to ~2:05).
- [ ] Confirm the room is gone:

      curl http://localhost:4000/health   # `activeRooms` no longer counts it

- [ ] Player B tries to join the old code and gets
      **"No room with that code."**
- [ ] Finished rooms are deleted about 1 minute after their last activity, on
      the same 5-second sweep. Note that `/health` `activeRooms` already excludes
      FINISHED rooms, so that counter returns to 0 as soon as a game ends — before
      cleanup runs.
- [ ] A room in PLACING/PLAYING is **not** reaped: leave two players mid-battle
      for 3+ minutes and confirm the room still exists (turns keep auto-firing).

### 3. The Turn Timer Test (server-authoritative turn clock)

- [ ] Open the game with two players.
- [ ] Player A takes a turn. The ring starts full and counts down 10s.
- [ ] Wait **11 seconds without firing**.
- [ ] The server fires a random shot for Player A (it appears in both battle
      logs) and the turn passes to Player B automatically.
- [ ] Player B now sees an active enemy board and their own ring running.
- [ ] Repeat and let the clock run out twice in a row; the game must keep
      progressing and never stall on an idle player.

### 4. The Cheat Test (information hiding)

Goal: Player B's ship coordinates never reach Player A's browser.

- [ ] Player A: open DevTools → **Network** → **WS** → select the socket
      connection → **Messages**.
- [ ] Filter frames for `room_update`.
- [ ] On every `room_update`, inspect `opponentBoard.cells`: values are only
      `unknown`, `miss`, `hit`, `sunk` — never `ship`.
- [ ] Inspect `opponentShips`: afloat ships are `{ name, length, sunk: false }`
      with **no `cells` field**. `cells` appears only after a ship is fully sunk.
- [ ] Fire a shot at empty water and confirm the response to Player A contains
      only the result for that coordinate, never a fleet array.
- [ ] Confirm the same in DevTools: search the filtered `room_update` frames for
      `"ship"`. Any hit must belong to your own `yourBoard`; the opponent data
      (`opponentBoard`, `opponentShips`) never contains it.

### 5. Disconnect / reconnect

- [ ] Two players in PLACING or PLAYING. Player A closes the tab.
- [ ] Player B immediately sees **"Opponent disconnected"** with a warning that
      the room closes in 30 seconds.
- [ ] Player A reopens the client within 30 seconds (same tab restored). The
      room resumes; Player B's warning clears.
- [ ] Repeat, but keep the tab closed for **35+ seconds**: Player B gets a
      `room_closed` message ("…did not return"), the board disappears and the
      lobby's active-room count drops.

### 6. Rate limiting

- [ ] In one browser profile, create and leave rooms five times within ten
      minutes. The sixth create is rejected with
      **"Too many rooms created…"**.
- [ ] Try to join with a random valid-looking code eleven times in a minute.
      The eleventh attempt is rejected with **"Too many failed join attempts…"**.
- [ ] A correct code still joins before the failure limit is hit.

### 7. Placement clock and auto-place

- [ ] Create a room, join, and let the placement countdown reach 0 without
      confirming.
- [ ] Both players are moved into the battle with a randomly placed fleet
      (the countdown reaching zero is the trigger, not page interaction).
- [ ] Start a rematch and confirm the 60-second clock restarts.

### 8. Lobby input validation

- [ ] Type `ABC` — Join stays disabled and an inline error explains the format.
- [ ] Type `AB0DE` (contains `0`) — Join stays disabled, error shown.
- [ ] Paste a lowercase code — it is upper-cased automatically and Join enables.
- [ ] Paste a real code from another room — joins successfully.

### 9. Copy and refresh persistence

- [ ] Copy the room code; it lands on the clipboard exactly as shown.
- [ ] With two players in a game, refresh Player A's tab. Within 30 seconds the
      game reattaches (same room, same board, same turn) instead of dropping A
      into the menu.

---

## Troubleshooting

- **Menu shows no active rooms / Multiplayer disabled** — the client socket is
  not connected. Check the server is running on `:4000` and that
  `VITE_SERVER_URL` (if set) points at it.
- **`room_closed` immediately after joining** — the code expired or the host
  left. Create a fresh room.
- **Timers look frozen** — clocks are server-authoritative; check the server
  process is alive. `curl http://localhost:4000/health` reports `uptime` and
  `activeRooms`.
