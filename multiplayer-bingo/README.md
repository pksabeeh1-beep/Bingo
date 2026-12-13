# Multiplayer Bingo

A real-time 5x5 Bingo game built with HTML, CSS, JavaScript, Node.js and WebSocket (`ws`). Supports up to five total participants per room, including AI bots.

## Features
- Online rooms with room codes (maximum five human players and bots combined).
- Solo play against 1–4 bots.
- Online rooms can add bots before the game starts.
- Manual board entry or a random shuffled 1–25 board; random boards remain editable.
- Duplicate/range validation for all boards.
- Turn-based number selection: the active player chooses a number from their own board and it is marked on every board.
- Easy, Medium and Hard bots. Medium/Hard bots prioritize numbers that complete or advance their own lines.
- Mobile vibration on the local player's turn where the browser/device supports the Vibration API.
- Winner confetti and a short generated sound effect.
- Host can restart a finished game; boards are retained and human players must ready up again.

## Run locally
```bash
npm install
npm start
```
Open http://localhost:3000.

## Deploy
Use a Node.js Web Service host that supports long-lived WebSocket connections. Build command: `npm install`; start command: `npm start`.


## UI update v1.2
- Colorful centered Bingo landing page.
- Separate Play with Friends and Play with Bots flows.
- Friends flow exposes Create Room / Join with Room Code.
- Bots flow exposes bot count and difficulty before starting.
- Existing Node.js, WebSocket game logic and Render commands remain unchanged.
