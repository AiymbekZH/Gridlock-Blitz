import { createServer } from 'node:http';
import { AuthoritativeRoomHub } from './roomHub';

const port = Number(process.env.PORT || 8787);
const hub = new AuthoritativeRoomHub();

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        service: 'gridlock-blitz-authoritative-server',
        status: 'online',
        activeRooms: hub.getActiveRoomCount(),
        tickRateHz: 20,
      }),
    );
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

server.on('upgrade', (req, socket, head) => {
  const handled = hub.handleUpgrade(req, socket, head);
  if (!handled) {
    socket.destroy();
  }
});

server.listen(port, () => {
  console.log(`[GRIDLOCK BLITZ] Authoritative 1v1 Room Server listening on ws://localhost:${port}/ws`);
});
