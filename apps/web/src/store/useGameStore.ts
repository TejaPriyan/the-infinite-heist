import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import {
  DifficultyLevel,
  DirectorPersonality,
  GameSimulation,
  GameWorldState,
  PlayerInputPayload,
  validateAndApplyDirectorDecision,
} from '@infinite-heist/shared';
import { soundEngine } from '../audio/soundEngine.js';

export type ScreenName =
  | 'BOOT'
  | 'MAIN_MENU'
  | 'LOBBY'
  | 'BRIEFING'
  | 'GAMEPLAY'
  | 'RESULTS';

interface SettingsState {
  mouseSensitivity: number;
  masterVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  aiVoiceAwareness: boolean;
  pushToTalk: boolean;
  reducedEffects: boolean;
  firstPersonCamera: boolean;
}

interface ChatEntry {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
}

interface GameStore {
  screen: ScreenName;
  mode: 'SOLO' | 'MULTIPLAYER' | 'TRAINING';
  playerId: string;
  codename: string;
  color: string;
  difficulty: DifficultyLevel;
  personality: DirectorPersonality;
  paused: boolean;
  showHowToPlay: boolean;
  showSettings: boolean;
  connectionError: string | null;
  world: GameWorldState | null;
  localSimulation: GameSimulation | null;
  socket: Socket | null;
  chatMessages: ChatEntry[];
  settings: SettingsState;

  setScreen: (screen: ScreenName) => void;
  setProfile: (codename: string, color: string) => void;
  setConfig: (difficulty: DifficultyLevel, personality: DirectorPersonality) => void;
  updateSettings: (partial: Partial<SettingsState>) => void;
  togglePause: () => void;
  setShowHowToPlay: (show: boolean) => void;
  setShowSettings: (show: boolean) => void;

  startSoloOrTraining: (isTraining: boolean) => void;
  createMultiplayerRoom: () => void;
  joinMultiplayerRoom: (roomCode: string) => void;
  toggleReady: () => void;
  proceedToBriefing: () => void;
  launchActiveMission: () => void;
  sendPlayerInput: (input: PlayerInputPayload) => void;
  submitVoiceOrPlanTranscript: (transcript: string) => void;
  sendChatMessage: (text: string, exposeToWarden: boolean) => void;
  leaveMission: () => void;
}

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000';

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'BOOT',
  mode: 'SOLO',
  playerId: 'local_operative',
  codename: 'SPECTRE-01',
  color: '#00f0ff',
  difficulty: 'SPECIALIST',
  personality: 'THE_OBSERVER',
  paused: false,
  showHowToPlay: false,
  showSettings: false,
  connectionError: null,
  world: null,
  localSimulation: null,
  socket: null,
  chatMessages: [],
  settings: {
    mouseSensitivity: 1.0,
    masterVolume: 0.7,
    sfxVolume: 0.8,
    voiceVolume: 0.9,
    aiVoiceAwareness: true,
    pushToTalk: true,
    reducedEffects: false,
    firstPersonCamera: false,
  },

  setScreen: (screen) => set({ screen }),
  setProfile: (codename, color) => set({ codename, color }),
  setConfig: (difficulty, personality) => set({ difficulty, personality }),
  updateSettings: (partial) =>
    set((state) => {
      const next = { ...state.settings, ...partial };
      soundEngine.masterVolume = next.masterVolume;
      soundEngine.sfxVolume = next.sfxVolume;
      soundEngine.voiceVolume = next.voiceVolume;
      return { settings: next };
    }),
  togglePause: () => set((s) => ({ paused: !s.paused })),
  setShowHowToPlay: (showHowToPlay) => set({ showHowToPlay }),
  setShowSettings: (showSettings) => set({ showSettings }),

  startSoloOrTraining: (isTraining) => {
    const { codename, color, difficulty, personality } = get();
    const sim = new GameSimulation(
      isTraining ? 'TRAINING' : 'SOLO-OPS',
      Date.now(),
      isTraining ? 'OPERATIVE' : difficulty,
      personality
    );
    sim.addPlayer('local_operative', codename, color);
    sim.state.status = 'BRIEFING';
    set({
      mode: isTraining ? 'TRAINING' : 'SOLO',
      playerId: 'local_operative',
      localSimulation: sim,
      world: { ...sim.state },
      screen: 'BRIEFING',
      paused: false,
      connectionError: null,
    });
  },

  createMultiplayerRoom: () => {
    const { codename, color, difficulty, personality, socket: oldSocket } = get();
    oldSocket?.disconnect();
    const socket = io(SERVER_URL, { timeout: 4000 });

    socket.on('connect_error', () => {
      set({
        connectionError:
          'Multiplayer server unreachable on ' +
          SERVER_URL +
          '. You can play Solo Mode immediately without a server, or start apps/server.',
      });
    });

    socket.on('game:state', (state: GameWorldState) => {
      const prevAnnCount = get().world?.recentAnnouncements.length ?? 0;
      if (state.recentAnnouncements.length > prevAnnCount) {
        const latest = state.recentAnnouncements[state.recentAnnouncements.length - 1];
        if (latest) soundEngine.speakWardenAnnouncement(latest.text);
      }

      let nextScreen = get().screen;
      if (state.status === 'BRIEFING') nextScreen = 'BRIEFING';
      else if (state.status === 'ACTIVE') nextScreen = 'GAMEPLAY';
      else if (state.status === 'COMPLETED' || state.status === 'FAILED')
        nextScreen = 'RESULTS';

      set({ world: state, screen: nextScreen });
    });

    socket.on('chat:broadcast', (msg: ChatEntry) => {
      set((s) => ({ chatMessages: [...s.chatMessages.slice(-25), msg] }));
    });

    socket.emit(
      'room:create',
      { codename, color, difficulty, personality },
      (res: { ok: boolean; playerId?: string; state?: GameWorldState; error?: string }) => {
        if (!res.ok || !res.state || !res.playerId) {
          set({ connectionError: res.error ?? 'Failed to create room' });
          return;
        }
        set({
          mode: 'MULTIPLAYER',
          socket,
          playerId: res.playerId,
          world: res.state,
          screen: 'LOBBY',
          connectionError: null,
        });
      }
    );
  },

  joinMultiplayerRoom: (roomCode) => {
    const { codename, color, socket: oldSocket } = get();
    oldSocket?.disconnect();
    const socket = io(SERVER_URL, { timeout: 4000 });

    socket.on('connect_error', () => {
      set({
        connectionError:
          'Could not connect to multiplayer backend. Ensure apps/server is running.',
      });
    });

    socket.on('game:state', (state: GameWorldState) => {
      let nextScreen = get().screen;
      if (state.status === 'BRIEFING') nextScreen = 'BRIEFING';
      else if (state.status === 'ACTIVE') nextScreen = 'GAMEPLAY';
      else if (state.status === 'COMPLETED' || state.status === 'FAILED')
        nextScreen = 'RESULTS';
      set({ world: state, screen: nextScreen });
    });

    socket.on('chat:broadcast', (msg: ChatEntry) => {
      set((s) => ({ chatMessages: [...s.chatMessages.slice(-25), msg] }));
    });

    socket.emit(
      'room:join',
      { roomCode: roomCode.toUpperCase(), codename, color },
      (res: { ok: boolean; playerId?: string; state?: GameWorldState; error?: string }) => {
        if (!res.ok || !res.state || !res.playerId) {
          set({ connectionError: res.error ?? 'Unable to join room' });
          return;
        }
        set({
          mode: 'MULTIPLAYER',
          socket,
          playerId: res.playerId,
          world: res.state,
          screen: 'LOBBY',
          connectionError: null,
        });
      }
    );
  },

  toggleReady: () => {
    const { socket, world, playerId } = get();
    if (!socket || !world) return;
    const current = world.players[playerId]?.ready ?? false;
    socket.emit('room:ready', !current);
  },

  proceedToBriefing: () => {
    const { mode, socket } = get();
    if (mode === 'MULTIPLAYER' && socket) {
      socket.emit('mission:briefing');
    } else {
      set({ screen: 'BRIEFING' });
    }
  },

  launchActiveMission: () => {
    const { mode, socket, localSimulation } = get();
    if (mode === 'MULTIPLAYER' && socket) {
      socket.emit('mission:start');
    } else if (localSimulation) {
      localSimulation.startMission();
      set({ world: { ...localSimulation.state }, screen: 'GAMEPLAY', paused: false });
    }
  },

  sendPlayerInput: (input) => {
    const { mode, socket, localSimulation, playerId, paused } = get();
    if (paused) return;

    if (mode === 'MULTIPLAYER' && socket) {
      socket.emit('player:input', input);
    } else if (localSimulation) {
      const prevObjectives = { ...localSimulation.state.objectives };
      const prevAnnLen = localSimulation.state.recentAnnouncements.length;

      localSimulation.applyPlayerInput(playerId, input);
      localSimulation.step(input.dt);

      const nextObjectives = localSimulation.state.objectives;
      if (
        nextObjectives.getKeycard !== prevObjectives.getKeycard ||
        nextObjectives.hackSecurity !== prevObjectives.hackSecurity ||
        nextObjectives.disableVaultLaser !== prevObjectives.disableVaultLaser ||
        nextObjectives.stealEchoCore !== prevObjectives.stealEchoCore
      ) {
        soundEngine.playObjectiveComplete();
      }

      if (localSimulation.state.recentAnnouncements.length > prevAnnLen) {
        const latest =
          localSimulation.state.recentAnnouncements[
            localSimulation.state.recentAnnouncements.length - 1
          ];
        if (latest) soundEngine.speakWardenAnnouncement(latest.text);
      }

      const status = localSimulation.state.status;
      set({
        world: { ...localSimulation.state },
        screen: status === 'COMPLETED' || status === 'FAILED' ? 'RESULTS' : 'GAMEPLAY',
      });
    }
  },

  submitVoiceOrPlanTranscript: (transcript) => {
    const { mode, socket, localSimulation, settings } = get();
    if (!settings.aiVoiceAwareness || !transcript.trim()) return;

    if (mode === 'MULTIPLAYER' && socket) {
      socket.emit('voice:transcript', { transcript, isWhisper: false });
    } else if (localSimulation) {
      localSimulation.director.recordTranscript(
        transcript,
        localSimulation.state.elapsedSec
      );
      const decision = localSimulation.director.decide(localSimulation.state);
      validateAndApplyDirectorDecision(
        decision,
        localSimulation.state,
        localSimulation.director
      );
      const latest =
        localSimulation.state.recentAnnouncements[
          localSimulation.state.recentAnnouncements.length - 1
        ];
      if (latest) soundEngine.speakWardenAnnouncement(latest.text);
      set({ world: { ...localSimulation.state } });
    }
  },

  sendChatMessage: (text, exposeToWarden) => {
    const { mode, socket, codename } = get();
    if (!text.trim()) return;
    if (mode === 'MULTIPLAYER' && socket) {
      socket.emit('chat:message', { text, exposeToWarden });
    } else {
      set((s) => ({
        chatMessages: [
          ...s.chatMessages.slice(-25),
          {
            id: String(Date.now()),
            sender: codename,
            text,
            timestamp: Date.now(),
          },
        ],
      }));
      if (exposeToWarden) {
        get().submitVoiceOrPlanTranscript(text);
      }
    }
  },

  leaveMission: () => {
    const { socket } = get();
    socket?.disconnect();
    set({
      socket: null,
      localSimulation: null,
      world: null,
      paused: false,
      screen: 'MAIN_MENU',
    });
  },
}));
