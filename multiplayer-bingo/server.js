const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  const requested = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(PUBLIC, requested);
  if (!file.startsWith(PUBLIC + path.sep) && file !== path.join(PUBLIC, 'index.html')) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file);
    const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
    res.end(data);
  });
});
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });
const rooms = new Map();
const send = (ws, data) => { if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data)); };
const code = () => Math.random().toString(36).slice(2, 7).toUpperCase();
const validBoard = b => Array.isArray(b) && b.length === 25 && b.every(n => Number.isInteger(n) && n >= 1 && n <= 25) && new Set(b).size === 25;
function getCompletedLines(board, called) {
  const marked = new Set(called), lines = [];
  for (let r = 0; r < 5; r++) lines.push({ id: `R${r}`, numbers: Array.from({length: 5}, (_, c) => board[r * 5 + c]) });
  for (let c = 0; c < 5; c++) lines.push({ id: `C${c}`, numbers: Array.from({length: 5}, (_, r) => board[r * 5 + c]) });
  lines.push({ id: 'D0', numbers: Array.from({length: 5}, (_, i) => board[i * 5 + i]) });
  lines.push({ id: 'D1', numbers: Array.from({length: 5}, (_, i) => board[i * 5 + (4 - i)]) });
  return lines.filter(line => line.numbers.every(n => marked.has(n))).map(line => line.id);
}
function nextTurn(room, fromId) {
  const order = room.turnOrder;
  if (!order.length) { room.currentTurnPlayerId = null; return; }
  let index = order.indexOf(fromId);
  for (let step = 1; step <= order.length; step++) {
    const candidate = order[(Math.max(index, -1) + step) % order.length];
    const player = room.players.get(candidate);
    if (player && player.ws) { room.currentTurnPlayerId = candidate; return; }
  }
  room.currentTurnPlayerId = null;
}
function snapshot(room) {
  return {
    type: 'state', roomCode: room.code, status: room.status, hostId: room.hostId,
    called: room.called, winner: room.winner, currentTurnPlayerId: room.currentTurnPlayerId,
    turnNumber: room.turnNumber,
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, ready: p.ready, online: !!p.ws, board: p.board, bingoLines: p.bingoLines || [] }))
  };
}
function broadcast(room) { const state = snapshot(room); for (const p of room.players.values()) send(p.ws, state); }
function error(ws, message) { send(ws, { type: 'error', message }); }
function addPlayer(room, player) { room.players.set(player.id, player); room.turnOrder.push(player.id); }

wss.on('connection', ws => {
  const playerId = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let currentRoom = null, currentPlayer = null;
  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return error(ws, 'Invalid message.'); }
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'create') {
      if (currentRoom) return error(ws, 'നിങ്ങൾ ഇതിനകം ഒരു Room-ലാണ്.');
      let roomCode; do { roomCode = code(); } while (rooms.has(roomCode));
      const name = String(msg.name || 'Player').trim().slice(0, 18) || 'Player';
      const room = { code: roomCode, hostId: playerId, status: 'lobby', called: [], winner: null, players: new Map(), turnOrder: [], currentTurnPlayerId: null, turnNumber: 0 };
      const player = { id: playerId, name, board: null, ready: false, bingoLines: [], ws };
      addPlayer(room, player); rooms.set(roomCode, room); currentRoom = room; currentPlayer = player;
      send(ws, { type: 'joined', playerId, roomCode }); broadcast(room); return;
    }
    if (msg.type === 'join') {
      if (currentRoom) return error(ws, 'നിങ്ങൾ ഇതിനകം ഒരു Room-ലാണ്.');
      const room = rooms.get(String(msg.roomCode || '').trim().toUpperCase());
      if (!room) return error(ws, 'Room കണ്ടെത്താനായില്ല.');
      if (room.status !== 'lobby') return error(ws, 'ഈ ഗെയിം ഇതിനകം ആരംഭിച്ചു.');
      if (room.players.size >= 5) return error(ws, 'Room നിറഞ്ഞിരിക്കുന്നു (പരമാവധി 5 പേർ).');
      const name = String(msg.name || 'Player').trim().slice(0, 18) || 'Player';
      const player = { id: playerId, name, board: null, ready: false, bingoLines: [], ws };
      addPlayer(room, player); currentRoom = room; currentPlayer = player;
      send(ws, { type: 'joined', playerId, roomCode: room.code }); broadcast(room); return;
    }
    if (!currentRoom || !currentPlayer) return error(ws, 'ആദ്യം ഒരു Room Create ചെയ്യുകയോ Join ചെയ്യുകയോ ചെയ്യുക.');
    const room = currentRoom;
    if (msg.type === 'board') {
      if (room.status !== 'lobby') return error(ws, 'ഗെയിം ആരംഭിച്ചു കഴിഞ്ഞു.');
      if (currentPlayer.ready) return error(ws, 'ബോർഡ് മാറ്റാൻ ആദ്യം Not Ready അമർത്തുക.');
      if (!validBoard(msg.board)) return error(ws, '1 മുതൽ 25 വരെയുള്ള ഓരോ നമ്പറും ഒരിക്കൽ മാത്രം നൽകണം.');
      currentPlayer.board = msg.board; broadcast(room); return;
    }
    if (msg.type === 'ready') {
      if (room.status !== 'lobby') return error(ws, 'ഗെയിം ആരംഭിച്ചു കഴിഞ്ഞു.');
      if (!currentPlayer.board) return error(ws, 'ആദ്യം 1 മുതൽ 25 വരെയുള്ള എല്ലാ നമ്പറുകളും നൽകുക.');
      currentPlayer.ready = !!msg.ready; broadcast(room); return;
    }
    if (msg.type === 'start') {
      if (playerId !== room.hostId) return error(ws, 'Room Host-ന് മാത്രമേ ഗെയിം ആരംഭിക്കാനാകൂ.');
      const players = [...room.players.values()];
      if (players.length < 2) return error(ws, 'കളിക്കാൻ കുറഞ്ഞത് 2 പേർ വേണം.');
      if (players.some(p => !p.ready || !p.board)) return error(ws, 'എല്ലാ കളിക്കാരും ബോർഡ് പൂരിപ്പിച്ച് Ready ആകണം.');
      for (const p of players) p.bingoLines = [];
      room.status = 'playing'; room.currentTurnPlayerId = room.turnOrder.find(id => room.players.get(id)?.ws) || null; room.turnNumber = 1;
      broadcast(room); return;
    }
    if (msg.type === 'selectNumber') {
      if (room.status !== 'playing' || room.winner) return;
      if (room.currentTurnPlayerId !== playerId) return error(ws, 'ഇപ്പോൾ നിങ്ങളുടെ ഊഴമല്ല. നിങ്ങളുടെ Turn വരുന്നത് വരെ കാത്തിരിക്കുക.');
      const number = Number(msg.number);
      if (!Number.isInteger(number) || number < 1 || number > 25) return error(ws, '1 മുതൽ 25 വരെയുള്ള നമ്പർ മാത്രം തിരഞ്ഞെടുക്കാം.');
      if (room.called.includes(number)) return error(ws, 'ഈ നമ്പർ ഇതിനകം Mark ചെയ്തിട്ടുണ്ട്. മറ്റൊരു നമ്പർ തിരഞ്ഞെടുക്കൂ.');
      if (!currentPlayer.board || !currentPlayer.board.includes(number)) return error(ws, 'നിങ്ങളുടെ ബോർഡിലുള്ള നമ്പർ മാത്രം തിരഞ്ഞെടുക്കാം.');
      room.called.push(number);
      for (const p of room.players.values()) {
        if (!p.board) continue;
        const completed = getCompletedLines(p.board, room.called);
        const used = new Set(p.bingoLines);
        for (const lineId of completed) if (!used.has(lineId)) { p.bingoLines.push(lineId); used.add(lineId); }
      }
      const winner = [...room.players.values()].find(p => p.bingoLines.length >= 5);
      if (winner) { room.winner = { id: winner.id, name: winner.name }; room.status = 'finished'; room.currentTurnPlayerId = null; }
      else { const previous = room.currentTurnPlayerId; nextTurn(room, previous); room.turnNumber += 1; }
      broadcast(room); return;
    }
  });
  ws.on('close', () => {
    if (!currentRoom || !currentPlayer) return;
    const room = currentRoom; currentPlayer.ws = null;
    if (room.status === 'lobby') {
      room.players.delete(playerId); room.turnOrder = room.turnOrder.filter(id => id !== playerId);
      if (room.players.size === 0) rooms.delete(room.code);
      else { if (room.hostId === playerId) room.hostId = room.players.keys().next().value; broadcast(room); }
    } else {
      if (room.currentTurnPlayerId === playerId && room.status === 'playing') nextTurn(room, playerId);
      broadcast(room);
    }
  });
});
server.listen(PORT, '0.0.0.0', () => console.log(`Bingo server running at http://localhost:${PORT}`));
