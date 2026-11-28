import { io, type Socket } from 'socket.io-client';
import { publicEnv } from './env';

let socket: Socket | null = null;

/**
 * Shared Socket.IO connection to the API's /realtime namespace. Created lazily and
 * not auto-connected; call `.connect()` once the user is signed in. The session
 * cookie authenticates the handshake. Events carry IDs only, never PHI: refetch
 * details through the API (e.g. invalidate the matching TanStack Query key).
 */
export function getSocket(): Socket {
  socket ??= io(publicEnv.NEXT_PUBLIC_REALTIME_URL, {
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket'],
  });
  return socket;
}
