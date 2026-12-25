import { z } from 'zod';

export const RoomIdSchema = z.enum([
  'exterior_entrance',
  'security_checkpoint',
  'main_lobby',
  'east_corridor',
  'west_corridor',
  'security_control',
  'research_lab',
  'server_room',
  'ventilation_route',
  'central_vault',
  'extraction_point',
]);

export const PlayerStanceSchema = z.enum(['STAND', 'CROUCH', 'SPRINT']);

export const DifficultySchema = z.enum(['OPERATIVE', 'SPECIALIST', 'NIGHTMARE']);

export const DirectorPersonalitySchema = z.enum([
  'THE_OBSERVER',
  'THE_INTERROGATOR',
  'THE_HUNTER',
]);

export const PlayerInputSchema = z.object({
  seq: z.number().int().nonnegative(),
  moveX: z.number().min(-1).max(1),
  moveZ: z.number().min(-1).max(1),
  rotation: z.number().finite(),
  stance: PlayerStanceSchema,
  flashlightOn: z.boolean(),
  interact: z.boolean(),
  ping: z.boolean(),
  dt: z.number().min(0.001).max(0.25),
});

export const JoinRoomSchema = z.object({
  roomCode: z.string().trim().min(4).max(8).toUpperCase(),
  codename: z.string().trim().min(2).max(18),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  playerId: z.string().min(4).max(64).optional(),
});

export const CreateRoomSchema = z.object({
  codename: z.string().trim().min(2).max(18),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  difficulty: DifficultySchema.default('SPECIALIST'),
  personality: DirectorPersonalitySchema.default('THE_OBSERVER'),
});

export const VoiceTranscriptSchema = z.object({
  transcript: z.string().trim().min(1).max(280),
  isWhisper: z.boolean().default(false),
});

export const ChatMessageSchema = z.object({
  text: z.string().trim().min(1).max(240),
  exposeToWarden: z.boolean().default(false),
});

export const DirectorActionSchema = z.object({
  action: z.enum([
    'LOCK_DOOR',
    'UNLOCK_DOOR',
    'REDIRECT_GUARD',
    'INVESTIGATE_NOISE',
    'ACTIVATE_CAMERA',
    'TRIGGER_FALSE_ALARM',
    'CHANGE_LIGHTING',
    'START_LOCKDOWN',
    'ISSUE_ANNOUNCEMENT',
    'HOLD_POSITION',
    'NO_OP',
  ]),
  targetId: z.string().max(64).optional(),
  destinationRoom: RoomIdSchema.optional(),
  reason: z.string().min(3).max(200),
  announcement: z.string().max(160).optional(),
});
