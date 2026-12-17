import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { AuthoritativeRoomHub } from './server/roomHub';

function gridlockAuthoritativeWsPlugin(): Plugin {
  return {
    name: 'gridlock-authoritative-ws',
    configureServer(server) {
      if (!server.httpServer) return;
      const hub = new AuthoritativeRoomHub();
      server.httpServer.on('upgrade', (req, socket, head) => {
        hub.handleUpgrade(req, socket, head);
      });
    },
    configurePreviewServer(server) {
      if (!server.httpServer) return;
      const hub = new AuthoritativeRoomHub();
      server.httpServer.on('upgrade', (req, socket, head) => {
        hub.handleUpgrade(req, socket, head);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), gridlockAuthoritativeWsPlugin()],
  server: {
    port: 5190,
    host: true,
  },
});
