import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  ChatMessageSchema,
  CreateRoomSchema,
  JoinRoomSchema,
  PlayerInputSchema,
  validateAndApplyDirectorDecision,
  VoiceTranscriptSchema,
} from '@infinite-heist/shared';
import { RoomManager } from './roomManager.js';
import { evaluateWithOptionalLLM } from './llmDirector.js';

const PORT = Number(process.env.PORT ?? 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? '*';

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json({ limit: '64kb' }));

const roomManager = new RoomManager();

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    activeRooms: roomManager.rooms.size,
    aiMode: process.env.AI_DIRECTOR_MODE ?? 'offline',
  });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CORS_ORIGIN, methods: ['GET', 'POST'] },
});

io.on('connection', (socket) => {
  let currentRoomCode: string | null = null;

  socket.on('room:create', (rawPayload, callback) => {
    const parsed = CreateRoomSchema.safeParse(rawPayload);
    if (!parsed.success) {
      callback?.({ ok: false, error: 'Invalid room configuration' });
      return;
    }
    const { codename, color, difficulty, personality } = parsed.data;
    const session = roomManager.createRoom(socket.id, difficulty, personality);
    const playerId = socket.id;
    session.simulation.addPlayer(playerId, codename, color);
    session.socketToPlayerId.set(socket.id, playerId);
    currentRoomCode = session.code;

    socket.join(session.code);
    callback?.({ ok: true, roomCode: session.code, playerId, state: session.simulation.state });
    io.to(session.code).emit('game:state', session.simulation.state);
  });

  socket.on('room:join', (rawPayload, callback) => {
    const parsed = JoinRoomSchema.safeParse(rawPayload);
    if (!parsed.success) {
      callback?.({ ok: false, error: 'Invalid join request' });
      return;
    }
    const { roomCode, codename, color, playerId: requestedId } = parsed.data;
    const session = roomManager.rooms.get(roomCode);
    if (!session) {
      callback?.({ ok: false, error: 'Room not found' });
      return;
    }

    const playerId = requestedId ?? socket.id;
    const player = session.simulation.addPlayer(playerId, codename, color);
    if (!player) {
      callback?.({ ok: false, error: 'Crew room is at maximum capacity (4 players)' });
      return;
    }

    session.socketToPlayerId.set(socket.id, playerId);
    session.lastActivityAt = Date.now();
    currentRoomCode = roomCode;

    socket.join(roomCode);
    callback?.({ ok: true, roomCode, playerId, state: session.simulation.state });
    io.to(roomCode).emit('game:state', session.simulation.state);
  });

  socket.on('room:ready', (ready: boolean) => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session) return;
    const pid = session.socketToPlayerId.get(socket.id);
    if (pid && session.simulation.state.players[pid]) {
      session.simulation.state.players[pid].ready = Boolean(ready);
      io.to(currentRoomCode).emit('game:state', session.simulation.state);
    }
  });

  socket.on('mission:briefing', () => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session || session.hostSocketId !== socket.id) return;
    session.simulation.state.status = 'BRIEFING';
    io.to(currentRoomCode).emit('game:state', session.simulation.state);
  });

  socket.on('mission:start', () => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session || session.hostSocketId !== socket.id) return;
    session.simulation.startMission();
    io.to(currentRoomCode).emit('game:state', session.simulation.state);
  });

  socket.on('player:input', (rawInput) => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session) return;
    const parsed = PlayerInputSchema.safeParse(rawInput);
    if (!parsed.success) return;

    const pid = session.socketToPlayerId.get(socket.id);
    if (pid) {
      session.simulation.applyPlayerInput(pid, parsed.data);
      session.lastActivityAt = Date.now();
    }
  });

  socket.on('voice:transcript', async (rawTranscript) => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session) return;
    const parsed = VoiceTranscriptSchema.safeParse(rawTranscript);
    if (!parsed.success) return;

    session.simulation.director.recordTranscript(
      parsed.data.transcript,
      session.simulation.state.elapsedSec
    );

    try {
      const rawDecision = await evaluateWithOptionalLLM(
        session.simulation.state,
        session.simulation.director
      );
      const applied = validateAndApplyDirectorDecision(
        rawDecision,
        session.simulation.state,
        session.simulation.director
      );
      if (applied.action !== 'NO_OP') {
        io.to(currentRoomCode).emit('warden:action', applied);
      }
    } catch (err) {
      console.error('[THE INFINITE HEIST] Director evaluation error:', err);
    }
  });

  socket.on('chat:message', (rawMsg) => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session) return;
    const parsed = ChatMessageSchema.safeParse(rawMsg);
    if (!parsed.success) return;
    const pid = session.socketToPlayerId.get(socket.id);
    const sender = pid ? session.simulation.state.players[pid]?.codename ?? 'Operative' : 'Operative';

    io.to(currentRoomCode).emit('chat:broadcast', {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender,
      text: parsed.data.text,
      timestamp: Date.now(),
    });

    if (parsed.data.exposeToWarden) {
      session.simulation.director.recordTranscript(
        parsed.data.text,
        session.simulation.state.elapsedSec
      );
    }
  });

  // WebRTC Voice Signaling (restricted to peers inside the same room)
  socket.on('webrtc:signal', (payload: unknown) => {
    if (!currentRoomCode || !payload || typeof payload !== 'object') return;
    const { to, data } = payload as { to?: unknown; data?: unknown };
    if (typeof to !== 'string' || !to) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session || !session.socketToPlayerId.has(to) || to === socket.id) return;
    io.to(to).emit('webrtc:signal', {
      from: socket.id,
      data,
    });
  });

  socket.on('disconnect', () => {
    if (!currentRoomCode) return;
    const session = roomManager.rooms.get(currentRoomCode);
    if (!session) return;
    const pid = session.socketToPlayerId.get(socket.id);
    if (pid && session.simulation.state.players[pid]) {
      session.simulation.state.players[pid].connected = false;
    }
    io.to(currentRoomCode).emit('game:state', session.simulation.state);
  });
});

// Authoritative 20Hz simulation loop
setInterval(() => {
  for (const [code, session] of roomManager.rooms.entries()) {
    if (session.simulation.state.status === 'ACTIVE') {
      session.simulation.step(0.05);
      io.to(code).emit('game:state', session.simulation.state);
    }
  }
  roomManager.cleanupAbandonedRooms();
}, 50);

server.listen(PORT, () => {
  console.log(`[THE INFINITE HEIST] Server listening on http://localhost:${PORT}`);
});
