/**
 * socket.ts — single Socket.io-client instance
 *
 * The socket is created with autoConnect: false so it stays disconnected
 * until the player explicitly clicks "Play".
 * Call socket.connect() to open the connection.
 */
import { io } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001';

export const socket = io(SERVER_URL, {
  autoConnect: false,   // connect only when the player clicks Play
});
