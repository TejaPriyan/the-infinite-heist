import { describe, expect, it } from 'vitest';
import {
  CreateRoomSchema,
  createBaseDoors,
  createProceduralMissionObjects,
  GameSimulation,
  OfflineScriptedDirector,
  PlayerInputSchema,
  validateAndApplyDirectorDecision,
  validateMissionSolvability,
} from '../index.js';

describe('THE INFINITE HEIST - Core Game & Security Rules', () => {
  it('1. enforces room capacity of maximum 4 players', () => {
    const sim = new GameSimulation('ROOM01', 101);
    expect(sim.addPlayer('p1', 'Ghost', '#00f0ff')).not.toBeNull();
    expect(sim.addPlayer('p2', 'Cipher', '#00ff88')).not.toBeNull();
    expect(sim.addPlayer('p3', 'Valkyrie', '#ffaa00')).not.toBeNull();
    expect(sim.addPlayer('p4', 'Spectre', '#ff3366')).not.toBeNull();
    expect(sim.addPlayer('p5', 'Overflow', '#ffffff')).toBeNull();
  });

  it('2. preserves room isolation across independent GameSimulation instances', () => {
    const roomA = new GameSimulation('ROOM_A', 111);
    const roomB = new GameSimulation('ROOM_B', 222);

    roomA.addPlayer('p1', 'Alpha', '#00f0ff');
    roomA.startMission();
    roomA.state.objectives.getKeycard = true;

    expect(roomB.state.players['p1']).toBeUndefined();
    expect(roomB.state.objectives.getKeycard).toBe(false);
  });

  it('3. rejects invalid network messages via Zod schemas', () => {
    const badInput = PlayerInputSchema.safeParse({
      seq: -5,
      moveX: 99,
      moveZ: 0,
      rotation: NaN,
      stance: 'FLYING',
      flashlightOn: 'yes',
      interact: true,
      ping: false,
      dt: 50,
    });
    expect(badInput.success).toBe(false);

    const badRoom = CreateRoomSchema.safeParse({
      codename: 'A',
      color: 'not-a-hex',
    });
    expect(badRoom.success).toBe(false);
  });

  it('4. enforces door access permissions (Keycard & Hack requirements)', () => {
    const sim = new GameSimulation('DOOR01', 42);
    const player = sim.addPlayer('p1', 'Cipher', '#00f0ff')!;
    sim.startMission();

    const securityDoor = sim.state.doors.find((d) => d.id === 'door_west_sec')!;
    expect(securityDoor.requiresKeycard).toBe(true);
    expect(securityDoor.state).toBe('LOCKED');

    // Move player next to security door without keycard
    player.position = { x: securityDoor.position.x, z: securityDoor.position.z + 1.5 };
    const openedWithoutCard = sim.handlePlayerInteraction(player, 0.1);
    expect(openedWithoutCard).toBe(false);
    expect(securityDoor.state).toBe('LOCKED');

    // Grant keycard and try again
    player.hasKeycard = true;
    const openedWithCard = sim.handlePlayerInteraction(player, 0.1);
    expect(openedWithCard).toBe(true);
    expect(securityDoor.state).toBe('OPEN');
  });

  it('5. enforces objective preconditions before Echo Core theft and Extraction', () => {
    const sim = new GameSimulation('OBJ01', 99);
    const player = sim.addPlayer('p1', 'Wraith', '#00f0ff')!;
    sim.startMission();

    const coreObj = sim.state.interactables.find((i) => i.type === 'ECHO_CORE')!;
    player.position = { ...coreObj.position };

    // Cannot steal Echo Core before hacking security & disabling vault laser
    expect(sim.handlePlayerInteraction(player, 5.0)).toBe(false);
    expect(sim.state.objectives.stealEchoCore).toBe(false);

    // Unlock preconditions
    sim.state.objectives.hackSecurity = true;
    sim.state.objectives.disableVaultLaser = true;
    expect(sim.handlePlayerInteraction(player, 5.0)).toBe(true);
    expect(sim.state.objectives.stealEchoCore).toBe(true);
  });

  it('6. calculates mission completion and summary metrics accurately', () => {
    const sim = new GameSimulation('EXTR01', 777);
    const player = sim.addPlayer('p1', 'Zero', '#00f0ff')!;
    sim.startMission();
    sim.state.objectives.getKeycard = true;
    sim.state.objectives.hackSecurity = true;
    sim.state.objectives.disableVaultLaser = true;
    sim.state.objectives.stealEchoCore = true;

    const beacon = sim.state.interactables.find((i) => i.type === 'EXTRACTION_BEACON')!;
    player.position = { ...beacon.position };
    sim.handlePlayerInteraction(player, 3.0);

    expect(sim.state.status).toBe('COMPLETED');
    expect(sim.state.summary).not.toBeNull();
    expect(sim.state.summary?.success).toBe(true);
    expect(sim.state.summary?.objectivesCompleted).toBe(5);
  });

  it('7. guarantees procedural mission solvability across 25 random seeds', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const doors = createBaseDoors();
      const { entryRoom, interactables } = createProceduralMissionObjects(seed * 97);
      const keycard = interactables.find((i) => i.type === 'KEYCARD')!;
      const consoleObj = interactables.find((i) => i.type === 'SECURITY_CONSOLE')!;

      expect(
        validateMissionSolvability(entryRoom, keycard.roomId, consoleObj.roomId, doors)
      ).toBe(true);
    }
  });

  it('8. validates Director actions and rejects invalid schemas safely', () => {
    const sim = new GameSimulation('DIR01', 500);
    sim.startMission();
    sim.state.elapsedSec = 25;

    const validDecision = validateAndApplyDirectorDecision(
      {
        action: 'REDIRECT_GUARD',
        targetId: 'guard_01',
        destinationRoom: 'server_room',
        reason: 'Suspicious acoustic activity in server wing',
        announcement: 'Patrol vector updated.',
      },
      sim.state,
      sim.director
    );
    expect(validDecision.action).toBe('REDIRECT_GUARD');
    expect(sim.state.guards[0].state).toBe('INVESTIGATE');

    const invalidFallback = validateAndApplyDirectorDecision(
      { action: 'TELEPORT_BOSS', targetId: 'hack_system' },
      sim.state,
      sim.director
    );
    expect(invalidFallback.action).toBe('NO_OP');
  });

  it('9. enforces Director action cooldowns and global rate limits', () => {
    const director = new OfflineScriptedDirector();
    expect(director.canExecuteAction('LOCK_DOOR', 10, 'THE_OBSERVER')).toBe(true);
    director.commitAction('LOCK_DOOR', 10);

    // Immediately requesting another LOCK_DOOR at t=12 must be rejected
    expect(director.canExecuteAction('LOCK_DOOR', 12, 'THE_OBSERVER')).toBe(false);
    // After 18s cooldown (t=30), it is permitted again
    expect(director.canExecuteAction('LOCK_DOOR', 30, 'THE_OBSERVER')).toBe(true);
  });

  it('10. parses intercepted voice plans in Solo/Offline mode without API credentials', () => {
    const sim = new GameSimulation('SOLO01', 888);
    sim.addPlayer('solo_1', 'Operative', '#00f0ff');
    sim.startMission();
    sim.state.elapsedSec = 15;

    sim.director.recordTranscript(
      "Let's wait until the guard passes and then sneak into the server room",
      15
    );
    const decision = sim.director.decide(sim.state);
    expect(decision.action).toBe('REDIRECT_GUARD');
    expect(decision.destinationRoom).toBe('server_room');
  });

  it('11. supports multiplayer player reconnection without losing inventory state', () => {
    const sim = new GameSimulation('RECON1', 333);
    const p1 = sim.addPlayer('p_persist', 'Echo', '#00ff88')!;
    p1.hasKeycard = true;
    p1.connected = false;

    const reconnected = sim.addPlayer('p_persist', 'Echo', '#00ff88')!;
    expect(reconnected.connected).toBe(true);
    expect(reconnected.hasKeycard).toBe(true);
  });
});
