# Multiplayer Bingo (Turn-Based)

A real-time browser Bingo game for 2–5 players using Node.js, Express-free HTTP, and WebSockets.

## Features
- One room supports up to 5 players.
- Each player manually enters a unique arrangement of numbers 1–25 in a 5×5 board.
- Every board must contain each number from 1 to 25 exactly once.
- Players take turns in join order. The active player clicks an unmarked number on their own board.
- That number is marked on every player's board.
- Turns rotate automatically: Player 1 → Player 2 → ... → Player 5 → Player 1.
- BINGO is earned by completing five distinct rows, columns, or diagonals. The first player to complete five wins.

## Run on Windows
1. Install the current Node.js LTS release from https://nodejs.org/en/download
2. Open PowerShell in this folder.
3. Run `npm install`
4. Run `npm start`
5. Open http://localhost:3000 in your browser.

To play on multiple devices connected to the same Wi-Fi, open the server computer's LAN IPv4 address on each device (for example, `http://192.168.1.10:3000`) and allow Node.js through Windows Firewall when prompted.

## Notes
- The first player is the room host and starts the game after everyone is ready.
- If a player disconnects during a game, their turn is skipped. Rejoining an in-progress room is not supported in this version.
- Room state is held in server memory and resets when the server stops.
