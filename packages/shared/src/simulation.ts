import {
  DifficultyLevel,
  DirectorPersonality,
  DoorEntity,
  GameWorldState,
  GuardEntity,
  PlayerEntity,
  PlayerInputPayload,
  RoomId,
  Vec2,
  WallSegment,
} from './types.js';
import {
  createBaseDoors,
  createProceduralMissionObjects,
  FACILITY_ROOMS,
  FACILITY_WALLS,
  findRoomPath,
  getRoomAtPosition,
  validateMissionSolvability,
} from './facility.js';
import {
  OfflineScriptedDirector,
  validateAndApplyDirectorDecision,
} from './director.js';

export function lineIntersectsAABB(
  p1: Vec2,
  p2: Vec2,
  box: { minX: number; maxX: number; minZ: number; maxZ: number }
): boolean {
  let tmin = 0;
  let tmax = 1;
  const dx = p2.x - p1.x;
  const dz = p2.z - p1.z;

  if (Math.abs(dx) < 1e-6) {
    if (p1.x < box.minX || p1.x > box.maxX) return false;
  } else {
    const ood = 1 / dx;
    let t1 = (box.minX - p1.x) * ood;
    let t2 = (box.maxX - p1.x) * ood;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (p1.z < box.minZ || p1.z > box.maxZ) return false;
  } else {
    const ood = 1 / dz;
    let t1 = (box.minZ - p1.z) * ood;
    let t2 = (box.maxZ - p1.z) * ood;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return true;
}

export function hasLineOfSight(
  from: Vec2,
  to: Vec2,
  walls: WallSegment[],
  doors: DoorEntity[]
): boolean {
  for (const w of walls) {
    if (lineIntersectsAABB(from, to, w)) return false;
  }
  for (const d of doors) {
    if (d.state !== 'OPEN') {
      const box = {
        minX: d.position.x - d.size.width / 2,
        maxX: d.position.x + d.size.width / 2,
        minZ: d.position.z - d.size.depth / 2,
        maxZ: d.position.z + d.size.depth / 2,
      };
      if (lineIntersectsAABB(from, to, box)) return false;
    }
  }
  return true;
}

export class GameSimulation {
  public state: GameWorldState;
  public director: OfflineScriptedDirector;
  private lastDirectorEvalSec = 0;

  constructor(
    roomCode: string,
    seed: number = Date.now(),
    difficulty: DifficultyLevel = 'SPECIALIST',
    personality: DirectorPersonality = 'THE_OBSERVER'
  ) {
    this.director = new OfflineScriptedDirector();
    this.state = this.createInitialState(roomCode, seed, difficulty, personality);
  }

  public createInitialState(
    roomCode: string,
    seed: number,
    difficulty: DifficultyLevel,
    personality: DirectorPersonality
  ): GameWorldState {
    const doors = createBaseDoors();
    const { entryRoom, accessCode, interactables, cameras } =
      createProceduralMissionObjects(seed);

    const keycardObj = interactables.find((i) => i.type === 'KEYCARD')!;
    const consoleObj = interactables.find((i) => i.type === 'SECURITY_CONSOLE')!;

    // Verify procedural mission solvability
    const isSolvable = validateMissionSolvability(
      entryRoom,
      keycardObj.roomId,
      consoleObj.roomId,
      doors
    );
    if (!isSolvable) {
      // Unlock non-vault doors if custom seed ever created a dead-end
      for (const d of doors) {
        if (d.toRoom !== 'central_vault') d.requiresKeycard = false;
      }
    }

    const guards: GuardEntity[] = [
      {
        id: 'guard_01',
        name: 'Aegis Unit Alpha',
        position: { x: 0, z: 6 },
        rotation: 0,
        currentRoom: 'main_lobby',
        state: 'PATROL',
        patrolRoute: ['main_lobby', 'security_checkpoint', 'main_lobby', 'east_corridor'],
        patrolIndex: 0,
        targetPosition: null,
        lastKnownPlayerPos: null,
        investigationTimer: 0,
        awareness: 0,
      },
      {
        id: 'guard_02',
        name: 'Aegis Unit Beta',
        position: { x: -23, z: -2 },
        rotation: 0,
        currentRoom: 'west_corridor',
        state: 'PATROL',
        patrolRoute: ['west_corridor', 'server_room', 'west_corridor', 'main_lobby'],
        patrolIndex: 0,
        targetPosition: null,
        lastKnownPlayerPos: null,
        investigationTimer: 0,
        awareness: 0,
      },
    ];

    const roomLighting = Object.keys(FACILITY_ROOMS).reduce(
      (acc, r) => {
        acc[r as RoomId] = FACILITY_ROOMS[r as RoomId].lightingMode;
        return acc;
      },
      {} as Record<RoomId, 'NORMAL' | 'DIM' | 'EMERGENCY'>
    );

    return {
      roomCode,
      seed,
      status: 'LOBBY',
      difficulty,
      personality,
      elapsedSec: 0,
      alarmLevel: 0,
      lockdownRemainingSec: 0,
      entryRoom,
      accessCode,
      objectives: {
        getKeycard: false,
        hackSecurity: false,
        disableVaultLaser: false,
        stealEchoCore: false,
        extractTeam: false,
      },
      players: {},
      guards,
      doors,
      cameras,
      interactables,
      roomLighting,
      recentAnnouncements: [
        {
          id: 'init_ann',
          text: 'WARDEN OS v9.4 ONLINE. Acoustic and optical arrays calibrated.',
          timestamp: 0,
        },
      ],
      directorLog: [],
      detectionCount: 0,
      summary: null,
    };
  }

  public addPlayer(id: string, codename: string, color: string): PlayerEntity | null {
    const existing = this.state.players[id];
    if (existing) {
      existing.connected = true;
      return existing;
    }
    if (Object.keys(this.state.players).length >= 4) {
      return null;
    }
    const spawnCenter = FACILITY_ROOMS[this.state.entryRoom].center;
    const offset = Object.keys(this.state.players).length * 1.8 - 1.8;

    const player: PlayerEntity = {
      id,
      codename,
      color,
      position: { x: spawnCenter.x + offset, z: spawnCenter.z },
      rotation: Math.PI,
      stance: 'STAND',
      flashlightOn: true,
      currentRoom: this.state.entryRoom,
      hasKeycard: false,
      carryingEchoCore: false,
      detectionLevel: 0,
      interactingWith: null,
      ready: false,
      connected: true,
      speaking: false,
      pingPosition: null,
      pingExpiresAt: 0,
    };
    this.state.players[id] = player;
    return player;
  }

  public removePlayer(id: string): void {
    delete this.state.players[id];
  }

  public startMission(): void {
    this.state.status = 'ACTIVE';
    this.state.elapsedSec = 0;
    const spawnCenter = FACILITY_ROOMS[this.state.entryRoom].center;
    let idx = 0;
    for (const p of Object.values(this.state.players)) {
      p.position = { x: spawnCenter.x + idx * 1.8 - 1.5, z: spawnCenter.z };
      p.currentRoom = this.state.entryRoom;
      p.detectionLevel = 0;
      idx++;
    }
  }

  public applyPlayerInput(playerId: string, input: PlayerInputPayload): void {
    const player = this.state.players[playerId];
    if (!player || this.state.status !== 'ACTIVE') return;

    const dt = Math.min(Math.max(input.dt, 0.001), 0.1);
    player.stance = input.stance;
    player.rotation = input.rotation;
    player.flashlightOn = input.flashlightOn;

    const speed =
      input.stance === 'SPRINT' ? 8.5 : input.stance === 'CROUCH' ? 3.2 : 5.5;

    const len = Math.hypot(input.moveX, input.moveZ);
    const nx = len > 1 ? input.moveX / len : input.moveX;
    const nz = len > 1 ? input.moveZ / len : input.moveZ;

    const candidatePos: Vec2 = {
      x: player.position.x + nx * speed * dt,
      z: player.position.z + nz * speed * dt,
    };

    player.position = this.resolveCollisions(player.position, candidatePos, 0.55);
    player.currentRoom = getRoomAtPosition(player.position);

    if (input.stance === 'SPRINT' && len > 0.2) {
      this.director.recordNoise(player.currentRoom, this.state.elapsedSec);
    }

    if (input.ping) {
      player.pingPosition = { ...player.position };
      player.pingExpiresAt = this.state.elapsedSec + 6;
    }

    if (input.interact) {
      this.handlePlayerInteraction(player, dt);
    } else {
      player.interactingWith = null;
    }
  }

  private resolveCollisions(oldPos: Vec2, newPos: Vec2, radius: number): Vec2 {
    const resolved = { ...newPos };
    const collides = (pos: Vec2): boolean => {
      if (pos.x < -31 || pos.x > 33 || pos.z < -37 || pos.z > 41) return true;
      for (const w of FACILITY_WALLS) {
        if (
          pos.x + radius > w.minX &&
          pos.x - radius < w.maxX &&
          pos.z + radius > w.minZ &&
          pos.z - radius < w.maxZ
        ) {
          return true;
        }
      }
      for (const d of this.state.doors) {
        if (d.state !== 'OPEN') {
          const halfW = d.size.width / 2;
          const halfD = d.size.depth / 2;
          if (
            pos.x + radius > d.position.x - halfW &&
            pos.x - radius < d.position.x + halfW &&
            pos.z + radius > d.position.z - halfD &&
            pos.z - radius < d.position.z + halfD
          ) {
            return true;
          }
        }
      }
      return false;
    };

    if (collides(resolved)) {
      const tryX = { x: newPos.x, z: oldPos.z };
      const tryZ = { x: oldPos.x, z: newPos.z };
      if (!collides(tryX)) return tryX;
      if (!collides(tryZ)) return tryZ;
      return oldPos;
    }
    return resolved;
  }

  public handlePlayerInteraction(player: PlayerEntity, dt: number): boolean {
    // 1. Check nearby doors within 3.2m
    for (const door of this.state.doors) {
      const dist = Math.hypot(
        player.position.x - door.position.x,
        player.position.z - door.position.z
      );
      if (dist <= 3.2) {
        if (door.lockedByDirectorUntil > this.state.elapsedSec) {
          return false;
        }
        if (door.requiresKeycard && !this.state.objectives.getKeycard && !player.hasKeycard) {
          return false;
        }
        if (door.requiresHack && !this.state.objectives.hackSecurity) {
          return false;
        }
        door.state = door.state === 'OPEN' ? 'CLOSED' : 'OPEN';
        return true;
      }
    }

    // 2. Check nearby mission interactables within 3.0m
    for (const obj of this.state.interactables) {
      if (obj.completed) continue;
      const dist = Math.hypot(
        player.position.x - obj.position.x,
        player.position.z - obj.position.z
      );
      if (dist <= 3.0) {
        // Preconditions check
        if (
          obj.type === 'ECHO_CORE' &&
          (!this.state.objectives.hackSecurity || !this.state.objectives.disableVaultLaser)
        ) {
          return false;
        }
        if (obj.type === 'EXTRACTION_BEACON' && !this.state.objectives.stealEchoCore) {
          return false;
        }

        player.interactingWith = obj.id;
        obj.progress = Math.min(100, obj.progress + (dt / obj.requiredTimeSec) * 100);

        if (obj.progress >= 100) {
          obj.completed = true;
          player.interactingWith = null;
          if (obj.type === 'KEYCARD') {
            player.hasKeycard = true;
            this.state.objectives.getKeycard = true;
            for (const d of this.state.doors) {
              if (d.requiresKeycard && !d.requiresHack) d.state = 'CLOSED';
            }
          } else if (obj.type === 'SECURITY_CONSOLE') {
            this.state.objectives.hackSecurity = true;
            for (const d of this.state.doors) {
              if (d.requiresHack) d.state = 'CLOSED';
            }
          } else if (obj.type === 'VAULT_TERMINAL') {
            this.state.objectives.disableVaultLaser = true;
          } else if (obj.type === 'ECHO_CORE') {
            player.carryingEchoCore = true;
            this.state.objectives.stealEchoCore = true;
          } else if (obj.type === 'EXTRACTION_BEACON') {
            this.state.objectives.extractTeam = true;
            this.completeMission(true, 'Echo Core extracted successfully.');
          }
        }
        return true;
      }
    }
    return false;
  }

  public step(dt: number): void {
    if (this.state.status !== 'ACTIVE') return;
    this.state.elapsedSec += dt;

    // Auto-unlock Director temporary door locks
    for (const d of this.state.doors) {
      if (d.lockedByDirectorUntil > 0 && this.state.elapsedSec >= d.lockedByDirectorUntil) {
        d.lockedByDirectorUntil = 0;
        d.state = 'CLOSED';
      }
    }

    if (this.state.lockdownRemainingSec > 0) {
      this.state.lockdownRemainingSec = Math.max(0, this.state.lockdownRemainingSec - dt);
    }

    // Step cameras
    for (const cam of this.state.cameras) {
      if (!cam.active) continue;
      cam.currentAngle =
        cam.baseAngle + Math.sin(this.state.elapsedSec * 1.1) * cam.sweepRange;
    }

    // Step guards & detection
    this.updateGuardsAndDetection(dt);

    // Periodic offline Director evaluation every 4 seconds
    if (this.state.elapsedSec - this.lastDirectorEvalSec >= 4.0) {
      this.lastDirectorEvalSec = this.state.elapsedSec;
      const decision = this.director.decide(this.state);
      if (decision.action !== 'NO_OP') {
        validateAndApplyDirectorDecision(decision, this.state, this.director);
      }
    }
  }

  private updateGuardsAndDetection(dt: number): void {
    const players = Object.values(this.state.players).filter((p) => p.connected);
    const difficultyMultiplier =
      this.state.difficulty === 'NIGHTMARE'
        ? 1.35
        : this.state.difficulty === 'OPERATIVE'
          ? 0.75
          : 1.0;

    for (const guard of this.state.guards) {
      let highestThreatPlayer: PlayerEntity | null = null;
      let shortestDist = Infinity;

      for (const player of players) {
        const dx = player.position.x - guard.position.x;
        const dz = player.position.z - guard.position.z;
        const dist = Math.hypot(dx, dz);

        const maxRange =
          player.stance === 'CROUCH' ? 10 : player.stance === 'SPRINT' ? 18 : 14;
        if (dist <= maxRange) {
          const angleToPlayer = Math.atan2(dx, dz);
          const angleDiff = Math.abs(
            Math.atan2(
              Math.sin(angleToPlayer - guard.rotation),
              Math.cos(angleToPlayer - guard.rotation)
            )
          );

          const inCone = angleDiff <= 1.05 || dist < 3.0;
          if (
            inCone &&
            hasLineOfSight(guard.position, player.position, FACILITY_WALLS, this.state.doors)
          ) {
            if (dist < shortestDist) {
              shortestDist = dist;
              highestThreatPlayer = player;
            }
          }
        }
      }

      if (highestThreatPlayer) {
        const gainRate = (18 / Math.max(shortestDist, 2.5)) * 26 * difficultyMultiplier;
        guard.awareness = Math.min(100, guard.awareness + gainRate * dt);
        highestThreatPlayer.detectionLevel = Math.max(
          highestThreatPlayer.detectionLevel,
          guard.awareness
        );
        guard.lastKnownPlayerPos = { ...highestThreatPlayer.position };

        if (guard.awareness >= 85) {
          if (guard.state !== 'PURSUE') {
            this.state.detectionCount += 1;
            this.state.alarmLevel = Math.min(3, this.state.alarmLevel + 1);
          }
          guard.state = 'PURSUE';
          guard.targetPosition = { ...highestThreatPlayer.position };
        } else if (guard.awareness >= 40) {
          guard.state = 'SUSPICIOUS';
          guard.targetPosition = { ...highestThreatPlayer.position };
        }

        // Capture condition if guard reaches player in PURSUE state during max alarm
        if (shortestDist <= 1.35 && guard.state === 'PURSUE' && this.state.alarmLevel >= 3) {
          this.completeMission(
            false,
            `${highestThreatPlayer.codename} was intercepted by ${guard.name} during high-alert lockdown.`
          );
          return;
        }
      } else {
        guard.awareness = Math.max(0, guard.awareness - 14 * dt);
        if (guard.state === 'PURSUE' && guard.lastKnownPlayerPos) {
          guard.state = 'SEARCH';
          guard.investigationTimer = 6;
        } else if (guard.state === 'SEARCH' || guard.state === 'INVESTIGATE') {
          guard.investigationTimer -= dt;
          if (guard.investigationTimer <= 0) {
            guard.state = 'RETURN_TO_PATROL';
          }
        } else if (guard.awareness < 15) {
          guard.state = 'PATROL';
        }
      }

      // Move guard toward target or patrol waypoint
      let waypoint: Vec2;
      if (
        (guard.state === 'PURSUE' ||
          guard.state === 'INVESTIGATE' ||
          guard.state === 'SUSPICIOUS') &&
        guard.targetPosition
      ) {
        waypoint = guard.targetPosition;
      } else {
        const targetRoomId = guard.patrolRoute[guard.patrolIndex % guard.patrolRoute.length];
        const path = findRoomPath(guard.currentRoom, targetRoomId, this.state.doors, true);
        const nextRoomId = path.length > 1 ? path[1] : targetRoomId;
        waypoint = FACILITY_ROOMS[nextRoomId].center;

        if (
          Math.hypot(
            guard.position.x - FACILITY_ROOMS[targetRoomId].center.x,
            guard.position.z - FACILITY_ROOMS[targetRoomId].center.z
          ) < 2.0
        ) {
          guard.patrolIndex = (guard.patrolIndex + 1) % guard.patrolRoute.length;
        }
      }

      const gdx = waypoint.x - guard.position.x;
      const gdz = waypoint.z - guard.position.z;
      const gdist = Math.hypot(gdx, gdz);
      if (gdist > 0.25) {
        const gSpeed = guard.state === 'PURSUE' ? 5.2 : 3.1;
        guard.rotation = Math.atan2(gdx, gdz);
        guard.position.x += (gdx / gdist) * gSpeed * dt;
        guard.position.z += (gdz / gdist) * gSpeed * dt;
        guard.currentRoom = getRoomAtPosition(guard.position);

        // Guards automatically open unlocked closed doors in their path
        for (const door of this.state.doors) {
          if (
            door.state === 'CLOSED' &&
            Math.hypot(
              guard.position.x - door.position.x,
              guard.position.z - door.position.z
            ) < 2.2
          ) {
            door.state = 'OPEN';
          }
        }
      }
    }

    // Decay player detection meters smoothly
    for (const p of players) {
      p.detectionLevel = Math.max(0, p.detectionLevel - 10 * dt);
    }
  }

  public completeMission(success: boolean, reason: string): void {
    this.state.status = success ? 'COMPLETED' : 'FAILED';
    const completedCount = Object.values(this.state.objectives).filter(Boolean).length;
    const stealthBonus = Math.max(0, 1000 - this.state.detectionCount * 250);
    const coordinationScore = Math.max(
      100,
      completedCount * 300 + (success ? 500 : 0) - Math.round(this.state.elapsedSec)
    );

    this.state.summary = {
      success,
      reason,
      durationSec: Math.round(this.state.elapsedSec),
      detectionEvents: this.state.detectionCount,
      objectivesCompleted: completedCount,
      totalObjectives: 5,
      coordinationScore,
      stealthBonus,
      wardenAdaptations: [...this.state.directorLog],
    };
  }
}
