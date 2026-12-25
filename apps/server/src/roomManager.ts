import {
  DifficultyLevel,
  DirectorPersonality,
  GameSimulation,
} from '@infinite-heist/shared';

export interface RoomSession {
  code: string;
  hostSocketId: string;
  simulation: GameSimulation;
  socketToPlayerId: Map<string, string>;
  lastActivityAt: number;
}

export class RoomManager {
  public rooms = new Map<string, RoomSession>();

  public generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return this.rooms.has(code) ? this.generateRoomCode() : code;
  }

  public createRoom(
    hostSocketId: string,
    difficulty: DifficultyLevel,
    personality: DirectorPersonality
  ): RoomSession {
    const code = this.generateRoomCode();
    const simulation = new GameSimulation(code, Date.now(), difficulty, personality);
    const session: RoomSession = {
      code,
      hostSocketId,
      simulation,
      socketToPlayerId: new Map(),
      lastActivityAt: Date.now(),
    };
    this.rooms.set(code, session);
    return session;
  }

  public cleanupAbandonedRooms(maxIdleMs = 1000 * 60 * 30): void {
    const now = Date.now();
    for (const [code, session] of this.rooms.entries()) {
      const anyConnected = Object.values(session.simulation.state.players).some(
        (p) => p.connected
      );
      if (!anyConnected && now - session.lastActivityAt > maxIdleMs) {
        this.rooms.delete(code);
      }
    }
  }
}
