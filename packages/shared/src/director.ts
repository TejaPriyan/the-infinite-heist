import {
  DirectorActionType,
  DirectorDecision,
  DirectorPersonality,
  GameWorldState,
  RoomId,
} from './types.js';
import { DirectorActionSchema } from './schemas.js';
import { FACILITY_ROOMS, findRoomPath } from './facility.js';

export interface DirectorMemory {
  lastActionAt: number;
  actionsThisMinute: number;
  minuteWindowStart: number;
  actionCooldowns: Partial<Record<DirectorActionType, number>>;
  recentTranscripts: { text: string; timestamp: number }[];
  recentNoises: { roomId: RoomId; timestamp: number }[];
}

export class OfflineScriptedDirector {
  public memory: DirectorMemory = {
    lastActionAt: 0,
    actionsThisMinute: 0,
    minuteWindowStart: 0,
    actionCooldowns: {},
    recentTranscripts: [],
    recentNoises: [],
  };

  private static COOLDOWNS_SEC: Record<DirectorActionType, number> = {
    LOCK_DOOR: 18,
    UNLOCK_DOOR: 10,
    REDIRECT_GUARD: 12,
    INVESTIGATE_NOISE: 10,
    ACTIVATE_CAMERA: 14,
    TRIGGER_FALSE_ALARM: 25,
    CHANGE_LIGHTING: 20,
    START_LOCKDOWN: 45,
    ISSUE_ANNOUNCEMENT: 12,
    HOLD_POSITION: 8,
    NO_OP: 2,
  };

  public recordTranscript(text: string, nowSec: number): void {
    this.memory.recentTranscripts.push({ text: text.toLowerCase(), timestamp: nowSec });
    if (this.memory.recentTranscripts.length > 10) {
      this.memory.recentTranscripts.shift();
    }
  }

  public recordNoise(roomId: RoomId, nowSec: number): void {
    this.memory.recentNoises.push({ roomId, timestamp: nowSec });
    if (this.memory.recentNoises.length > 12) {
      this.memory.recentNoises.shift();
    }
  }

  public canExecuteAction(
    action: DirectorActionType,
    nowSec: number,
    personality: DirectorPersonality
  ): boolean {
    if (action === 'NO_OP') return true;

    if (nowSec - this.memory.minuteWindowStart >= 60) {
      this.memory.minuteWindowStart = nowSec;
      this.memory.actionsThisMinute = 0;
    }

    const maxPerMinute =
      personality === 'THE_HUNTER' ? 8 : personality === 'THE_INTERROGATOR' ? 6 : 5;
    if (this.memory.actionsThisMinute >= maxPerMinute) {
      return false;
    }

    const minGlobalGap = personality === 'THE_HUNTER' ? 5 : 7;
    if (this.memory.lastActionAt > 0 && nowSec - this.memory.lastActionAt < minGlobalGap) {
      return false;
    }

    const readyAt = this.memory.actionCooldowns[action] ?? 0;
    return nowSec >= readyAt;
  }

  public commitAction(action: DirectorActionType, nowSec: number): void {
    if (action === 'NO_OP') return;
    this.memory.lastActionAt = nowSec;
    this.memory.actionsThisMinute += 1;
    const baseCd = OfflineScriptedDirector.COOLDOWNS_SEC[action] ?? 12;
    this.memory.actionCooldowns[action] = nowSec + baseCd;
  }

  public extractMentionedRoom(transcript: string): RoomId | null {
    const t = transcript.toLowerCase();
    const mappings: { keywords: string[]; room: RoomId }[] = [
      { keywords: ['east', 'east corridor'], room: 'east_corridor' },
      { keywords: ['west', 'west corridor'], room: 'west_corridor' },
      { keywords: ['server', 'servers'], room: 'server_room' },
      { keywords: ['lab', 'research', 'laboratory'], room: 'research_lab' },
      { keywords: ['vault', 'core', 'echo'], room: 'central_vault' },
      { keywords: ['vent', 'vents', 'duct', 'maintenance'], room: 'ventilation_route' },
      { keywords: ['control', 'security room', 'cameras'], room: 'security_control' },
      { keywords: ['lobby', 'main hall'], room: 'main_lobby' },
      { keywords: ['extract', 'helipad', 'exit', 'escape'], room: 'extraction_point' },
    ];

    for (const item of mappings) {
      if (item.keywords.some((kw) => t.includes(kw))) {
        return item.room;
      }
    }
    return null;
  }

  public decide(state: GameWorldState): DirectorDecision {
    const now = state.elapsedSec;
    const personality = state.personality;

    // 1. Check recent voice transcripts for intercepted plans
    const recentSpeech = this.memory.recentTranscripts.find((t) => now - t.timestamp <= 12);
    if (recentSpeech) {
      const targetRoom = this.extractMentionedRoom(recentSpeech.text);
      if (targetRoom) {
        // Consume transcript so we don't spam the same reaction
        this.memory.recentTranscripts = this.memory.recentTranscripts.filter(
          (t) => t !== recentSpeech
        );

        if (
          this.canExecuteAction('REDIRECT_GUARD', now, personality) &&
          state.guards.length > 0
        ) {
          const guard = state.guards[0];
          return {
            action: 'REDIRECT_GUARD',
            targetId: guard.id,
            destinationRoom: targetRoom,
            reason: `Intercepted crew voice plan mentioning ${FACILITY_ROOMS[targetRoom].name}`,
            announcement: `Acoustic sensors picked up your plan for the ${FACILITY_ROOMS[targetRoom].name}. Adjusting patrol vectors.`,
          };
        }

        if (this.canExecuteAction('LOCK_DOOR', now, personality)) {
          const candidateDoor = state.doors.find(
            (d) =>
              (d.fromRoom === targetRoom || d.toRoom === targetRoom) &&
              d.state === 'CLOSED' &&
              !d.requiresKeycard
          );
          if (candidateDoor) {
            return {
              action: 'LOCK_DOOR',
              targetId: candidateDoor.id,
              reason: `Preemptively sealing access to ${FACILITY_ROOMS[targetRoom].name} after vocal leak`,
              announcement: `I have already secured the obvious route into the ${FACILITY_ROOMS[targetRoom].name}.`,
            };
          }
        }
      }
    }

    // 2. React to confirmed noise events
    const recentNoise = this.memory.recentNoises.find((n) => now - n.timestamp <= 8);
    if (recentNoise && this.canExecuteAction('INVESTIGATE_NOISE', now, personality)) {
      this.memory.recentNoises = this.memory.recentNoises.filter((n) => n !== recentNoise);
      const guard = state.guards[0];
      if (guard) {
        return {
          action: 'INVESTIGATE_NOISE',
          targetId: guard.id,
          destinationRoom: recentNoise.roomId,
          reason: `Elevated acoustic signature in ${FACILITY_ROOMS[recentNoise.roomId].name}`,
          announcement: `You are moving faster than your clearance permits.`,
        };
      }
    }

    // 3. React to Echo Core theft
    if (
      state.objectives.stealEchoCore &&
      state.lockdownRemainingSec <= 0 &&
      this.canExecuteAction('START_LOCKDOWN', now, personality)
    ) {
      return {
        action: 'START_LOCKDOWN',
        reason: 'Echo Core removed from Central Vault containment',
        announcement: 'CRITICAL ALERT: Echo Core breach confirmed. Initiating sector containment.',
      };
    }

    // 4. Personality-driven ambient countermeasure
    if (
      personality === 'THE_INTERROGATOR' &&
      this.canExecuteAction('TRIGGER_FALSE_ALARM', now, personality) &&
      state.elapsedSec > 20
    ) {
      return {
        action: 'TRIGGER_FALSE_ALARM',
        destinationRoom: 'main_lobby',
        reason: 'Psychological pressure tactic to flush intruders',
        announcement: 'Your teamwork is statistically concerning. Let us test your nerves.',
      };
    }

    if (
      personality === 'THE_OBSERVER' &&
      this.canExecuteAction('ACTIVATE_CAMERA', now, personality) &&
      state.cameras.length > 0
    ) {
      return {
        action: 'ACTIVATE_CAMERA',
        targetId: state.cameras[0].id,
        reason: 'Widening optical surveillance sweep across primary junction',
        announcement: 'Optical telemetry expanded. Every shadow is indexed.',
      };
    }

    return {
      action: 'NO_OP',
      reason: 'Observing intruder patterns within acceptable parameters',
    };
  }
}

export function validateAndApplyDirectorDecision(
  rawDecision: unknown,
  state: GameWorldState,
  director: OfflineScriptedDirector
): DirectorDecision {
  const parsed = DirectorActionSchema.safeParse(rawDecision);
  if (!parsed.success) {
    return { action: 'NO_OP', reason: 'Invalid schema from AI provider; fallback to NO_OP' };
  }

  const decision = parsed.data;
  const now = state.elapsedSec;

  if (!director.canExecuteAction(decision.action, now, state.personality)) {
    return { action: 'NO_OP', reason: 'Action on cooldown or rate-limited' };
  }

  switch (decision.action) {
    case 'LOCK_DOOR': {
      // Fairness rule: max 2 doors locked by Warden simultaneously, and never block all paths
      const currentlyDirectorLocked = state.doors.filter(
        (d) => d.lockedByDirectorUntil > now
      ).length;
      if (currentlyDirectorLocked >= 2) {
        return { action: 'NO_OP', reason: 'Fairness cap reached for simultaneous locked doors' };
      }
      const door = state.doors.find((d) => d.id === decision.targetId);
      if (!door || door.state === 'LOCKED') {
        return { action: 'NO_OP', reason: 'Target door unavailable for locking' };
      }
      // Verify locking doesn't completely sever path to extraction if Echo Core is held
      const simulatedDoors = state.doors.map((d) =>
        d.id === door.id ? { ...d, state: 'LOCKED' as const } : d
      );
      const pathCheck = findRoomPath('central_vault', 'extraction_point', simulatedDoors, false);
      if (pathCheck[pathCheck.length - 1] !== 'extraction_point') {
        return {
          action: 'NO_OP',
          reason: 'Fairness check prevented locking the sole remaining extraction path',
        };
      }

      door.state = 'LOCKED';
      door.lockedByDirectorUntil = now + 15;
      break;
    }

    case 'UNLOCK_DOOR': {
      const door = state.doors.find((d) => d.id === decision.targetId);
      if (!door) return { action: 'NO_OP', reason: 'Door not found' };
      door.state = 'CLOSED';
      door.lockedByDirectorUntil = 0;
      break;
    }

    case 'REDIRECT_GUARD':
    case 'INVESTIGATE_NOISE': {
      const guard =
        state.guards.find((g) => g.id === decision.targetId) ?? state.guards[0];
      const destRoom = decision.destinationRoom ?? 'main_lobby';
      if (!guard || !FACILITY_ROOMS[destRoom]) {
        return { action: 'NO_OP', reason: 'Invalid guard or room target' };
      }
      guard.state = 'INVESTIGATE';
      guard.targetPosition = { ...FACILITY_ROOMS[destRoom].center };
      guard.investigationTimer = 10;
      break;
    }

    case 'ACTIVATE_CAMERA': {
      const cam =
        state.cameras.find((c) => c.id === decision.targetId) ?? state.cameras[0];
      if (!cam) return { action: 'NO_OP', reason: 'Camera not found' };
      cam.active = true;
      cam.overchargedUntil = now + 15;
      break;
    }

    case 'TRIGGER_FALSE_ALARM': {
      const room = decision.destinationRoom ?? 'main_lobby';
      state.roomLighting[room] = 'EMERGENCY';
      break;
    }

    case 'CHANGE_LIGHTING': {
      const room = decision.destinationRoom ?? 'main_lobby';
      state.roomLighting[room] = 'DIM';
      break;
    }

    case 'START_LOCKDOWN': {
      state.alarmLevel = Math.min(3, state.alarmLevel + 1);
      state.lockdownRemainingSec = 25;
      for (const r of Object.keys(state.roomLighting) as RoomId[]) {
        state.roomLighting[r] = 'EMERGENCY';
      }
      break;
    }

    case 'ISSUE_ANNOUNCEMENT':
    case 'HOLD_POSITION':
    case 'NO_OP':
      break;
  }

  director.commitAction(decision.action, now);

  if (decision.action !== 'NO_OP') {
    state.directorLog.push({
      timestamp: Math.round(now),
      action: decision.action,
      reason: decision.reason,
      announcement: decision.announcement,
    });
    if (decision.announcement) {
      state.recentAnnouncements.push({
        id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text: decision.announcement,
        timestamp: Math.round(now),
      });
      if (state.recentAnnouncements.length > 6) {
        state.recentAnnouncements.shift();
      }
    }
  }

  return decision;
}
