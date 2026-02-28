// TalkBox – Signaling Server
// Node.js / WebSocket server
// Nasaď na Railway.app alebo Render.com

const WebSocket = require('ws');
const http = require('http');

const PORT = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('TalkBox Signaling Server OK');
});

const wss = new WebSocket.Server({ server });

// rooms = { roomId: [ { ws, name } ] }
const rooms = {};

wss.on('connection', (ws) => {
  ws.room = null;
  ws.name = 'ANON';

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    // --- JOIN ---
    if (msg.type === 'join') {
      ws.room = msg.room;
      ws.name = msg.name || 'ANON';

      if (!rooms[ws.room]) rooms[ws.room] = [];
      rooms[ws.room].push({ ws, name: ws.name });

      console.log(`[${ws.room}] ${ws.name} joined (${rooms[ws.room].length} in room)`);

      // Notify existing members about the new peer
      rooms[ws.room].forEach(peer => {
        if (peer.ws !== ws && peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.send(JSON.stringify({ type: 'peer_joined', name: ws.name }));
          // Also tell the newcomer about existing peer
          ws.send(JSON.stringify({ type: 'peer_joined', name: peer.name }));
        }
      });
    }

    // --- AUDIO ---
    if (msg.type === 'audio' && ws.room) {
      const room = rooms[ws.room] || [];
      room.forEach(peer => {
        if (peer.ws !== ws && peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.send(JSON.stringify({
            type: 'audio',
            name: ws.name,
            data: msg.data,
            mimeType: msg.mimeType
          }));
        }
      });
      console.log(`[${ws.room}] Audio from ${ws.name} → forwarded`);
    }
  });

  ws.on('close', () => {
    if (!ws.room || !rooms[ws.room]) return;
    rooms[ws.room] = rooms[ws.room].filter(p => p.ws !== ws);
    console.log(`[${ws.room}] ${ws.name} left`);

    rooms[ws.room].forEach(peer => {
      if (peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(JSON.stringify({ type: 'peer_left', name: ws.name }));
      }
    });

    if (rooms[ws.room].length === 0) delete rooms[ws.room];
  });
});

server.listen(PORT, () => console.log(`TalkBox server running on port ${PORT}`));
