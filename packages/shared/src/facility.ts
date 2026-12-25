import {
  DoorEntity,
  InteractableObject,
  RoomDefinition,
  RoomId,
  SecurityCamera,
  Vec2,
  WallSegment,
} from './types.js';

export const FACILITY_ROOMS: Record<RoomId, RoomDefinition> = {
  exterior_entrance: {
    id: 'exterior_entrance',
    name: 'Exterior Service Entrance',
    bounds: { minX: -12, maxX: 12, minZ: 28, maxZ: 42 },
    center: { x: 0, z: 35 },
    color: '#101824',
    lightingMode: 'NORMAL',
    connectedRooms: ['security_checkpoint', 'ventilation_route'],
  },
  security_checkpoint: {
    id: 'security_checkpoint',
    name: 'Security Checkpoint',
    bounds: { minX: -12, maxX: 12, minZ: 14, maxZ: 28 },
    center: { x: 0, z: 21 },
    color: '#141e2e',
    lightingMode: 'NORMAL',
    connectedRooms: ['exterior_entrance', 'main_lobby'],
  },
  main_lobby: {
    id: 'main_lobby',
    name: 'Main Facility Lobby',
    bounds: { minX: -14, maxX: 14, minZ: -6, maxZ: 14 },
    center: { x: 0, z: 4 },
    color: '#111b29',
    lightingMode: 'NORMAL',
    connectedRooms: ['security_checkpoint', 'east_corridor', 'west_corridor', 'central_vault'],
  },
  west_corridor: {
    id: 'west_corridor',
    name: 'West Maintenance Corridor',
    bounds: { minX: -32, maxX: -14, minZ: -18, maxZ: 14 },
    center: { x: -23, z: -2 },
    color: '#151c26',
    lightingMode: 'NORMAL',
    connectedRooms: ['main_lobby', 'security_control', 'ventilation_route', 'server_room'],
  },
  east_corridor: {
    id: 'east_corridor',
    name: 'East Research Corridor',
    bounds: { minX: 14, maxX: 32, minZ: -18, maxZ: 14 },
    center: { x: 23, z: -2 },
    color: '#151c26',
    lightingMode: 'NORMAL',
    connectedRooms: ['main_lobby', 'research_lab', 'extraction_point'],
  },
  ventilation_route: {
    id: 'ventilation_route',
    name: 'Ventilation & Utility Ducts',
    bounds: { minX: -32, maxX: -12, minZ: 14, maxZ: 38 },
    center: { x: -22, z: 26 },
    color: '#0d131a',
    lightingMode: 'DIM',
    connectedRooms: ['exterior_entrance', 'west_corridor'],
  },
  security_control: {
    id: 'security_control',
    name: 'Security Control Room',
    bounds: { minX: -32, maxX: -14, minZ: -34, maxZ: -18 },
    center: { x: -23, z: -26 },
    color: '#1b162a',
    lightingMode: 'NORMAL',
    connectedRooms: ['west_corridor', 'server_room'],
  },
  server_room: {
    id: 'server_room',
    name: 'Quantum Server Wing',
    bounds: { minX: -14, maxX: 0, minZ: -38, maxZ: -22 },
    center: { x: -7, z: -30 },
    color: '#0e222e',
    lightingMode: 'NORMAL',
    connectedRooms: ['west_corridor', 'security_control', 'central_vault'],
  },
  research_lab: {
    id: 'research_lab',
    name: 'Photonic Research Lab',
    bounds: { minX: 0, maxX: 18, minZ: -38, maxZ: -22 },
    center: { x: 9, z: -30 },
    color: '#112529',
    lightingMode: 'NORMAL',
    connectedRooms: ['east_corridor', 'central_vault'],
  },
  central_vault: {
    id: 'central_vault',
    name: 'Central Echo Vault',
    bounds: { minX: -14, maxX: 14, minZ: -22, maxZ: -6 },
    center: { x: 0, z: -14 },
    color: '#221426',
    lightingMode: 'NORMAL',
    connectedRooms: ['main_lobby', 'server_room', 'research_lab'],
  },
  extraction_point: {
    id: 'extraction_point',
    name: 'Helipad Extraction Zone',
    bounds: { minX: 18, maxX: 34, minZ: -38, maxZ: -18 },
    center: { x: 26, z: -28 },
    color: '#0f291e',
    lightingMode: 'NORMAL',
    connectedRooms: ['east_corridor'],
  },
};

export function createBaseDoors(): DoorEntity[] {
  return [
    {
      id: 'door_ext_chk',
      name: 'Service Airlock',
      fromRoom: 'exterior_entrance',
      toRoom: 'security_checkpoint',
      position: { x: 0, z: 28 },
      size: { width: 4, depth: 1.2 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_ext_vent',
      name: 'Maintenance Grate',
      fromRoom: 'exterior_entrance',
      toRoom: 'ventilation_route',
      position: { x: -12, z: 33 },
      size: { width: 1.2, depth: 3.5 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_chk_lobby',
      name: 'Checkpoint Turnstile Gate',
      fromRoom: 'security_checkpoint',
      toRoom: 'main_lobby',
      position: { x: 0, z: 14 },
      size: { width: 4, depth: 1.2 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_vent_west',
      name: 'Duct Hatch West',
      fromRoom: 'ventilation_route',
      toRoom: 'west_corridor',
      position: { x: -22, z: 14 },
      size: { width: 3.5, depth: 1.2 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_lobby_west',
      name: 'West Bulkhead',
      fromRoom: 'main_lobby',
      toRoom: 'west_corridor',
      position: { x: -14, z: 4 },
      size: { width: 1.2, depth: 4 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_lobby_east',
      name: 'East Bulkhead',
      fromRoom: 'main_lobby',
      toRoom: 'east_corridor',
      position: { x: 14, z: 4 },
      size: { width: 1.2, depth: 4 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_west_sec',
      name: 'Security Operations Door',
      fromRoom: 'west_corridor',
      toRoom: 'security_control',
      position: { x: -23, z: -18 },
      size: { width: 4, depth: 1.2 },
      state: 'LOCKED',
      requiresKeycard: true,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_sec_srv',
      name: 'Server Access Partition',
      fromRoom: 'security_control',
      toRoom: 'server_room',
      position: { x: -14, z: -26 },
      size: { width: 1.2, depth: 4 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_east_lab',
      name: 'Research Lab Containment Door',
      fromRoom: 'east_corridor',
      toRoom: 'research_lab',
      position: { x: 16, z: -22 },
      size: { width: 3.6, depth: 1.2 },
      state: 'LOCKED',
      requiresKeycard: true,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_lobby_vault',
      name: 'Heavy Vault Blast Door',
      fromRoom: 'main_lobby',
      toRoom: 'central_vault',
      position: { x: 0, z: -6 },
      size: { width: 4.5, depth: 1.5 },
      state: 'LOCKED',
      requiresKeycard: true,
      requiresHack: true,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_srv_vault',
      name: 'Vault Cryptographic Conduit',
      fromRoom: 'server_room',
      toRoom: 'central_vault',
      position: { x: -7, z: -22 },
      size: { width: 3.5, depth: 1.2 },
      state: 'LOCKED',
      requiresKeycard: false,
      requiresHack: true,
      lockedByDirectorUntil: 0,
    },
    {
      id: 'door_east_ext',
      name: 'Extraction Helipad Airlock',
      fromRoom: 'east_corridor',
      toRoom: 'extraction_point',
      position: { x: 24, z: -18 },
      size: { width: 4, depth: 1.2 },
      state: 'CLOSED',
      requiresKeycard: false,
      requiresHack: false,
      lockedByDirectorUntil: 0,
    },
  ];
}

// Outer perimeter and interior divider wall segments (leaving openings around door positions)
export const FACILITY_WALLS: WallSegment[] = [
  // Outer bounds
  { id: 'w_north', minX: -35, maxX: 35, minZ: -40, maxZ: -38 },
  { id: 'w_south', minX: -35, maxX: 35, minZ: 42, maxZ: 44 },
  { id: 'w_west', minX: -34, maxX: -32, minZ: -40, maxZ: 44 },
  { id: 'w_east', minX: 34, maxX: 36, minZ: -40, maxZ: 44 },
  // Central Vault North/South dividers with door gaps
  { id: 'w_vault_n_l', minX: -14, maxX: -2.5, minZ: -6.6, maxZ: -5.4 },
  { id: 'w_vault_n_r', minX: 2.5, maxX: 14, minZ: -6.6, maxZ: -5.4 },
  { id: 'w_vault_s_l', minX: -14, maxX: -9, minZ: -22.6, maxZ: -21.4 },
  { id: 'w_vault_s_r', minX: -5, maxX: 14, minZ: -22.6, maxZ: -21.4 },
  // Lobby / Checkpoint divider (z = 14, door at x = 0)
  { id: 'w_chk_l', minX: -14, maxX: -2.2, minZ: 13.4, maxZ: 14.6 },
  { id: 'w_chk_r', minX: 2.2, maxX: 14, minZ: 13.4, maxZ: 14.6 },
  // Checkpoint / Exterior divider (z = 28, door at x = 0)
  { id: 'w_ext_l', minX: -12, maxX: -2.2, minZ: 27.4, maxZ: 28.6 },
  { id: 'w_ext_r', minX: 2.2, maxX: 12, minZ: 27.4, maxZ: 28.6 },
  // Lobby West Wall (x = -14, door at z = 4)
  { id: 'w_lob_w1', minX: -14.6, maxX: -13.4, minZ: -22, maxZ: 1.8 },
  { id: 'w_lob_w2', minX: -14.6, maxX: -13.4, minZ: 6.2, maxZ: 14 },
  // Lobby East Wall (x = 14, door at z = 4)
  { id: 'w_lob_e1', minX: 13.4, maxX: 14.6, minZ: -22, maxZ: 1.8 },
  { id: 'w_lob_e2', minX: 13.4, maxX: 14.6, minZ: 6.2, maxZ: 42 },
];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getRoomAtPosition(pos: Vec2): RoomId {
  for (const room of Object.values(FACILITY_ROOMS)) {
    const b = room.bounds;
    if (pos.x >= b.minX && pos.x <= b.maxX && pos.z >= b.minZ && pos.z <= b.maxZ) {
      return room.id;
    }
  }
  return 'main_lobby';
}

export function findRoomPath(
  start: RoomId,
  goal: RoomId,
  doors: DoorEntity[],
  allowLocked: boolean = false
): RoomId[] {
  if (start === goal) return [start];
  const queue: RoomId[][] = [[start]];
  const visited = new Set<RoomId>([start]);

  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1];

    const connectedDoors = doors.filter(
      (d) => d.fromRoom === current || d.toRoom === current
    );

    for (const door of connectedDoors) {
      if (!allowLocked && (door.state === 'LOCKED' || door.state === 'ALARM_RESTRICTED')) {
        continue;
      }
      const nextRoom = door.fromRoom === current ? door.toRoom : door.fromRoom;
      if (nextRoom === goal) {
        return [...path, nextRoom];
      }
      if (!visited.has(nextRoom)) {
        visited.add(nextRoom);
        queue.push([...path, nextRoom]);
      }
    }
  }
  return [start];
}

export function validateMissionSolvability(
  entryRoom: RoomId,
  keycardRoom: RoomId,
  consoleRoom: RoomId,
  doors: DoorEntity[]
): boolean {
  // Phase 1: Can player reach the Keycard from Entry without needing a keycard or hack?
  const unprivilegedDoors = doors.filter((d) => !d.requiresKeycard && !d.requiresHack);
  const pathToKeycard = findRoomPath(entryRoom, keycardRoom, unprivilegedDoors, true);
  if (pathToKeycard[pathToKeycard.length - 1] !== keycardRoom && entryRoom !== keycardRoom) {
    return false;
  }

  // Phase 2: With Keycard, can player reach the Security Console?
  const keycardDoors = doors.filter((d) => !d.requiresHack);
  const pathToConsole = findRoomPath(keycardRoom, consoleRoom, keycardDoors, true);
  if (pathToConsole[pathToConsole.length - 1] !== consoleRoom && keycardRoom !== consoleRoom) {
    return false;
  }

  // Phase 3: With Hack completed, can player reach Central Vault and then Extraction Point?
  const pathToVault = findRoomPath(consoleRoom, 'central_vault', doors, true);
  const pathToExtract = findRoomPath('central_vault', 'extraction_point', doors, true);

  return (
    pathToVault[pathToVault.length - 1] === 'central_vault' &&
    pathToExtract[pathToExtract.length - 1] === 'extraction_point'
  );
}

export function createProceduralMissionObjects(seed: number): {
  entryRoom: RoomId;
  accessCode: string;
  interactables: InteractableObject[];
  cameras: SecurityCamera[];
} {
  const rng = mulberry32(seed);
  const entryOptions: RoomId[] = ['exterior_entrance', 'ventilation_route'];
  const entryRoom = entryOptions[Math.floor(rng() * entryOptions.length)];

  const keycardRooms: RoomId[] = ['security_checkpoint', 'main_lobby', 'west_corridor'];
  const keycardRoom = keycardRooms[Math.floor(rng() * keycardRooms.length)];

  const consoleRooms: RoomId[] = ['security_control', 'research_lab'];
  const consoleRoom = consoleRooms[Math.floor(rng() * consoleRooms.length)];

  const accessCode = String(Math.floor(1000 + rng() * 9000));

  const interactables: InteractableObject[] = [
    {
      id: 'obj_keycard',
      type: 'KEYCARD',
      roomId: keycardRoom,
      position: {
        x: FACILITY_ROOMS[keycardRoom].center.x + 3,
        z: FACILITY_ROOMS[keycardRoom].center.z - 2,
      },
      label: 'Level-4 Security Keycard',
      completed: false,
      progress: 0,
      requiredTimeSec: 1.0,
      clueText: `Encrypted Vault PIN Fragment: ${accessCode}`,
    },
    {
      id: 'obj_console',
      type: 'SECURITY_CONSOLE',
      roomId: consoleRoom,
      position: {
        x: FACILITY_ROOMS[consoleRoom].center.x - 2,
        z: FACILITY_ROOMS[consoleRoom].center.z + 2,
      },
      label: 'Warden Firewall Override Console',
      completed: false,
      progress: 0,
      requiredTimeSec: 3.0,
    },
    {
      id: 'obj_vault_terminal',
      type: 'VAULT_TERMINAL',
      roomId: 'server_room',
      position: { x: -7, z: -29 },
      label: 'Vault Laser Grid Disabler',
      completed: false,
      progress: 0,
      requiredTimeSec: 2.5,
    },
    {
      id: 'obj_echo_core',
      type: 'ECHO_CORE',
      roomId: 'central_vault',
      position: { x: 0, z: -14 },
      label: 'THE ECHO CORE (Experimental AI Relic)',
      completed: false,
      progress: 0,
      requiredTimeSec: 2.5,
    },
    {
      id: 'obj_extraction',
      type: 'EXTRACTION_BEACON',
      roomId: 'extraction_point',
      position: { x: 26, z: -28 },
      label: 'Extraction Helipad Beacon',
      completed: false,
      progress: 0,
      requiredTimeSec: 1.5,
    },
  ];

  const cameras: SecurityCamera[] = [
    {
      id: 'cam_lobby',
      roomId: 'main_lobby',
      position: { x: -12, z: 12 },
      baseAngle: -0.7,
      currentAngle: -0.7,
      sweepRange: 0.8,
      active: true,
      overchargedUntil: 0,
    },
    {
      id: 'cam_east',
      roomId: 'east_corridor',
      position: { x: 23, z: 12 },
      baseAngle: 1.57,
      currentAngle: 1.57,
      sweepRange: 0.7,
      active: true,
      overchargedUntil: 0,
    },
    {
      id: 'cam_vault',
      roomId: 'central_vault',
      position: { x: 10, z: -8 },
      baseAngle: 2.4,
      currentAngle: 2.4,
      sweepRange: 0.9,
      active: true,
      overchargedUntil: 0,
    },
  ];

  return { entryRoom, accessCode, interactables, cameras };
}
