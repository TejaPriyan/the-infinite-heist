export type RoomId =
  | 'exterior_entrance'
  | 'security_checkpoint'
  | 'main_lobby'
  | 'east_corridor'
  | 'west_corridor'
  | 'security_control'
  | 'research_lab'
  | 'server_room'
  | 'ventilation_route'
  | 'central_vault'
  | 'extraction_point';

export type DoorState = 'OPEN' | 'CLOSED' | 'LOCKED' | 'DISABLED' | 'ALARM_RESTRICTED';

export type GuardState =
  | 'PATROL'
  | 'SUSPICIOUS'
  | 'INVESTIGATE'
  | 'ALERTED'
  | 'PURSUE'
  | 'SEARCH'
  | 'RETURN_TO_PATROL';

export type PlayerStance = 'STAND' | 'CROUCH' | 'SPRINT';

export type DirectorPersonality = 'THE_OBSERVER' | 'THE_INTERROGATOR' | 'THE_HUNTER';

export type DifficultyLevel = 'OPERATIVE' | 'SPECIALIST' | 'NIGHTMARE';

export type DirectorActionType =
  | 'LOCK_DOOR'
  | 'UNLOCK_DOOR'
  | 'REDIRECT_GUARD'
  | 'INVESTIGATE_NOISE'
  | 'ACTIVATE_CAMERA'
  | 'TRIGGER_FALSE_ALARM'
  | 'CHANGE_LIGHTING'
  | 'START_LOCKDOWN'
  | 'ISSUE_ANNOUNCEMENT'
  | 'HOLD_POSITION'
  | 'NO_OP';

export interface Vec2 {
  x: number;
  z: number;
}

export interface RoomDefinition {
  id: RoomId;
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  center: Vec2;
  color: string;
  lightingMode: 'NORMAL' | 'DIM' | 'EMERGENCY';
  connectedRooms: RoomId[];
}

export interface WallSegment {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DoorEntity {
  id: string;
  name: string;
  fromRoom: RoomId;
  toRoom: RoomId;
  position: Vec2;
  size: { width: number; depth: number };
  state: DoorState;
  requiresKeycard: boolean;
  requiresHack: boolean;
  lockedByDirectorUntil: number;
}

export interface InteractableObject {
  id: string;
  type: 'KEYCARD' | 'SECURITY_CONSOLE' | 'VAULT_TERMINAL' | 'ECHO_CORE' | 'EXTRACTION_BEACON';
  roomId: RoomId;
  position: Vec2;
  label: string;
  completed: boolean;
  progress: number; // 0 to 100
  requiredTimeSec: number;
  clueText?: string;
}

export interface SecurityCamera {
  id: string;
  roomId: RoomId;
  position: Vec2;
  baseAngle: number;
  currentAngle: number;
  sweepRange: number;
  active: boolean;
  overchargedUntil: number;
}

export interface GuardEntity {
  id: string;
  name: string;
  position: Vec2;
  rotation: number;
  currentRoom: RoomId;
  state: GuardState;
  patrolRoute: RoomId[];
  patrolIndex: number;
  targetPosition: Vec2 | null;
  lastKnownPlayerPos: Vec2 | null;
  investigationTimer: number;
  awareness: number; // 0 to 100
}

export interface PlayerEntity {
  id: string;
  codename: string;
  color: string;
  position: Vec2;
  rotation: number;
  stance: PlayerStance;
  flashlightOn: boolean;
  currentRoom: RoomId;
  hasKeycard: boolean;
  carryingEchoCore: boolean;
  detectionLevel: number; // 0 to 100
  interactingWith: string | null;
  ready: boolean;
  connected: boolean;
  speaking: boolean;
  pingPosition: Vec2 | null;
  pingExpiresAt: number;
}

export interface PlayerInputPayload {
  seq: number;
  moveX: number; // -1 to 1
  moveZ: number; // -1 to 1
  rotation: number;
  stance: PlayerStance;
  flashlightOn: boolean;
  interact: boolean;
  ping: boolean;
  dt: number;
}

export interface DirectorDecision {
  action: DirectorActionType;
  targetId?: string;
  destinationRoom?: RoomId;
  reason: string;
  announcement?: string;
}

export interface DirectorLogEntry {
  timestamp: number;
  action: DirectorActionType;
  reason: string;
  announcement?: string;
}

export interface MissionSummary {
  success: boolean;
  reason: string;
  durationSec: number;
  detectionEvents: number;
  objectivesCompleted: number;
  totalObjectives: number;
  coordinationScore: number;
  stealthBonus: number;
  wardenAdaptations: DirectorLogEntry[];
}

export interface GameWorldState {
  roomCode: string;
  seed: number;
  status: 'LOBBY' | 'BRIEFING' | 'ACTIVE' | 'COMPLETED' | 'FAILED';
  difficulty: DifficultyLevel;
  personality: DirectorPersonality;
  elapsedSec: number;
  alarmLevel: number; // 0 to 3
  lockdownRemainingSec: number;
  entryRoom: RoomId;
  accessCode: string;
  objectives: {
    getKeycard: boolean;
    hackSecurity: boolean;
    disableVaultLaser: boolean;
    stealEchoCore: boolean;
    extractTeam: boolean;
  };
  players: Record<string, PlayerEntity>;
  guards: GuardEntity[];
  doors: DoorEntity[];
  cameras: SecurityCamera[];
  interactables: InteractableObject[];
  roomLighting: Record<RoomId, 'NORMAL' | 'DIM' | 'EMERGENCY'>;
  recentAnnouncements: { id: string; text: string; timestamp: number }[];
  directorLog: DirectorLogEntry[];
  detectionCount: number;
  summary: MissionSummary | null;
}
