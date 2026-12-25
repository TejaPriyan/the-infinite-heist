import React, { useEffect, useRef, useState } from 'react';
import { FACILITY_ROOMS } from '@infinite-heist/shared';
import { useGameStore } from './store/useGameStore.js';
import { FacilityScene } from './game/FacilityScene.js';
import { VoiceManager } from './voice/voiceManager.js';

export function App() {
  const {
    screen,
    mode,
    world,
    playerId,
    codename,
    color,
    difficulty,
    personality,
    paused,
    showHowToPlay,
    showSettings,
    connectionError,
    chatMessages,
    settings,
    setScreen,
    setProfile,
    setConfig,
    updateSettings,
    togglePause,
    setShowHowToPlay,
    setShowSettings,
    startSoloOrTraining,
    createMultiplayerRoom,
    joinMultiplayerRoom,
    toggleReady,
    proceedToBriefing,
    launchActiveMission,
    submitVoiceOrPlanTranscript,
    sendChatMessage,
    leaveMission,
  } = useGameStore();

  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [whisperDraft, setWhisperDraft] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [exposeChatToWarden, setExposeChatToWarden] = useState(true);
  const voiceManagerRef = useRef<VoiceManager | null>(null);

  // Boot sequence auto-transition + URL ?room= query check
  useEffect(() => {
    if (screen === 'BOOT') {
      const timer = setTimeout(() => {
        const params = new URLSearchParams(window.location.search);
        const roomParam = params.get('room');
        if (roomParam) {
          setJoinCodeInput(roomParam.toUpperCase());
        }
        setScreen('MAIN_MENU');
      }, 1400);
      return () => clearTimeout(timer);
    }
  }, [screen, setScreen]);

  // Initialize optional SpeechRecognition adapter
  useEffect(() => {
    const vm = new VoiceManager((transcript) => {
      submitVoiceOrPlanTranscript(transcript);
    });
    voiceManagerRef.current = vm;
    return () => vm.cleanup();
  }, [submitVoiceOrPlanTranscript]);

  const currentPlayer = world?.players[playerId];

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative' }}>
      {/* Live 3D Facility Scene */}
      <FacilityScene isMenuPreview={screen !== 'GAMEPLAY'} />

      {/* A. BOOT SCREEN */}
      {screen === 'BOOT' && (
        <div className="overlay-screen">
          <div className="glass-panel" style={{ textAlign: 'center' }}>
            <h1 className="title-xl">THE INFINITE HEIST</h1>
            <p className="tagline">
              &ldquo;The building is listening. The building is learning. Don&rsquo;t let it
              hear your plan.&rdquo;
            </p>
            <div style={{ color: '#00ff9d', fontFamily: 'monospace' }}>
              [INITIALIZING WARDEN NEURAL GRID &amp; 3D FACILITY GEOMETRY...]
            </div>
          </div>
        </div>
      )}

      {/* B. MAIN MENU */}
      {screen === 'MAIN_MENU' && (
        <div className="overlay-screen">
          <div className="glass-panel">
            <h1 className="title-xl">THE INFINITE HEIST</h1>
            <p className="tagline">
              AI-Director Cooperative Stealth &amp; Escape | 1–4 Operatives
            </p>

            {connectionError && (
              <div
                style={{
                  background: 'rgba(255,42,85,0.16)',
                  border: '1px solid #ff2a55',
                  padding: 12,
                  borderRadius: 6,
                  marginBottom: 14,
                  fontSize: 13,
                }}
              >
                {connectionError}
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 120px 1fr 1fr',
                gap: 10,
                marginBottom: 16,
              }}
            >
              <div>
                <label style={{ fontSize: 12, color: '#7f94b0' }}>OPERATIVE CODENAME</label>
                <input
                  className="input-field"
                  value={codename}
                  onChange={(e) => setProfile(e.target.value, color)}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, color: '#7f94b0' }}>SUIT RIG</label>
                <input
                  type="color"
                  className="input-field"
                  style={{ height: 40, padding: 4 }}
                  value={color}
                  onChange={(e) => setProfile(codename, e.target.value)}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, color: '#7f94b0' }}>WARDEN PERSONALITY</label>
                <select
                  className="input-field"
                  value={personality}
                  onChange={(e) => setConfig(difficulty, e.target.value as any)}
                >
                  <option value="THE_OBSERVER">THE OBSERVER (Surveillance)</option>
                  <option value="THE_INTERROGATOR">THE INTERROGATOR (Psy-Ops)</option>
                  <option value="THE_HUNTER">THE HUNTER (Aggressive)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: '#7f94b0' }}>DIFFICULTY</label>
                <select
                  className="input-field"
                  value={difficulty}
                  onChange={(e) => setConfig(e.target.value as any, personality)}
                >
                  <option value="OPERATIVE">OPERATIVE</option>
                  <option value="SPECIALIST">SPECIALIST</option>
                  <option value="NIGHTMARE">NIGHTMARE</option>
                </select>
              </div>
            </div>

            <div className="btn-grid">
              <button className="btn" onClick={() => startSoloOrTraining(false)}>
                PLAY SOLO (OFFLINE READY)
              </button>
              <button className="btn" onClick={() => startSoloOrTraining(true)}>
                TRAINING SIMULATION
              </button>
              <button className="btn" onClick={createMultiplayerRoom}>
                CREATE CREW (2–4 CO-OP)
              </button>
              <button className="btn" onClick={() => setShowSettings(true)}>
                SETTINGS
              </button>
              <button className="btn" onClick={() => setShowHowToPlay(true)}>
                HOW TO PLAY
              </button>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <input
                className="input-field"
                placeholder="Enter 6-character Crew Room Code..."
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
              />
              <button
                className="btn"
                disabled={joinCodeInput.trim().length < 4}
                onClick={() => joinMultiplayerRoom(joinCodeInput)}
              >
                JOIN CREW
              </button>
            </div>
          </div>
        </div>
      )}

      {/* C. CREW LOBBY */}
      {screen === 'LOBBY' && world && (
        <div className="overlay-screen">
          <div className="glass-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>CREW LOBBY — ROOM CODE: {world.roomCode}</h2>
              <button
                className="btn"
                onClick={() => {
                  const url = `${window.location.origin}?room=${world.roomCode}`;
                  navigator.clipboard?.writeText(url);
                }}
              >
                COPY INVITE URL
              </button>
            </div>
            <p className="tagline" style={{ marginTop: 6 }}>
              Warden Profile: {world.personality} | Difficulty: {world.difficulty}
            </p>

            <div style={{ display: 'grid', gap: 10, margin: '18px 0' }}>
              {Object.values(world.players).map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    background: 'rgba(0,240,255,0.06)',
                    borderLeft: `4px solid ${p.color}`,
                    borderRadius: 4,
                  }}
                >
                  <span>
                    <strong>{p.codename}</strong> {p.id === playerId ? '(YOU)' : ''}
                  </span>
                  <span style={{ color: p.ready ? '#00ff9d' : '#ffae00' }}>
                    {p.connected ? (p.ready ? 'READY' : 'STANDING BY') : 'DISCONNECTED'}
                  </span>
                </div>
              ))}
            </div>

            <div className="btn-grid">
              <button className="btn" onClick={toggleReady}>
                {currentPlayer?.ready ? 'SET UNREADY' : 'READY FOR INFILTRATION'}
              </button>
              <button className="btn" onClick={proceedToBriefing}>
                OPEN MISSION BRIEFING
              </button>
              <button className="btn btn-danger" onClick={leaveMission}>
                LEAVE LOBBY
              </button>
            </div>
          </div>
        </div>
      )}

      {/* D. MISSION BRIEFING */}
      {screen === 'BRIEFING' && world && (
        <div className="overlay-screen">
          <div className="glass-panel">
            <h2 className="title-xl" style={{ fontSize: '1.8rem' }}>
              MISSION BRIEFING // OPERATION ECHO CORE
            </h2>
            <p className="tagline">
              Deterministic Seed #{world.seed} | Entry Vector:{' '}
              {FACILITY_ROOMS[world.entryRoom].name}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 16,
                marginBottom: 20,
                fontSize: 14,
                lineHeight: 1.6,
              }}
            >
              <div className="hud-box">
                <strong style={{ color: '#00f0ff' }}>PRIMARY OBJECTIVES</strong>
                <ol style={{ paddingLeft: 18, marginTop: 8 }}>
                  <li>Locate the Level-4 Security Keycard.</li>
                  <li>Hack the Warden Firewall Override Console.</li>
                  <li>Disable the Vault Laser Grid in the Quantum Server Wing.</li>
                  <li>Steal THE ECHO CORE from the Central Vault.</li>
                  <li>Reach the Helipad Extraction Zone.</li>
                </ol>
              </div>
              <div className="hud-box">
                <strong style={{ color: '#ffae00' }}>INTELLIGENCE &amp; THREAT ASSESSMENT</strong>
                <p style={{ marginTop: 8 }}>
                  <strong>Active Warden:</strong> {world.personality}
                </p>
                <p>
                  <strong>Acoustic Surveillance:</strong> Speaking room names aloud or via
                  exposed comms allows the Warden to redirect Aegis patrols or seal doors.
                </p>
                <p>
                  <strong>Vault PIN Fragment:</strong> {world.accessCode}
                </p>
              </div>
            </div>

            <div className="btn-grid">
              <button className="btn" onClick={launchActiveMission}>
                DEPLOY INTO FACILITY
              </button>
              <button className="btn btn-danger" onClick={leaveMission}>
                ABORT MISSION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* E. MAIN GAMEPLAY HUD */}
      {screen === 'GAMEPLAY' && world && (
        <div className="hud-layer">
          {/* Top Bar: Objectives, Stealth & Alarm State */}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}>
            <div className="hud-box" style={{ minWidth: 290 }}>
              <div style={{ fontSize: 12, color: '#00f0ff', fontWeight: 700 }}>
                OBJECTIVES — ROOM:{' '}
                {currentPlayer ? FACILITY_ROOMS[currentPlayer.currentRoom].name : ''}
              </div>
              <ul style={{ listStyle: 'none', fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
                <li style={{ color: world.objectives.getKeycard ? '#00ff9d' : '#e6f1ff' }}>
                  [{world.objectives.getKeycard ? '✓' : ' '}] 1. Acquire Level-4 Keycard
                </li>
                <li style={{ color: world.objectives.hackSecurity ? '#00ff9d' : '#e6f1ff' }}>
                  [{world.objectives.hackSecurity ? '✓' : ' '}] 2. Hack Security Override Console
                </li>
                <li style={{ color: world.objectives.disableVaultLaser ? '#00ff9d' : '#e6f1ff' }}>
                  [{world.objectives.disableVaultLaser ? '✓' : ' '}] 3. Disable Server Vault Lasers
                </li>
                <li style={{ color: world.objectives.stealEchoCore ? '#00ff9d' : '#e6f1ff' }}>
                  [{world.objectives.stealEchoCore ? '✓' : ' '}] 4. Steal THE ECHO CORE
                </li>
                <li style={{ color: world.objectives.extractTeam ? '#00ff9d' : '#e6f1ff' }}>
                  [{world.objectives.extractTeam ? '✓' : ' '}] 5. Reach Helipad Extraction
                </li>
              </ul>
            </div>

            <div className="hud-box" style={{ textAlign: 'center', minWidth: 260 }}>
              <div style={{ fontSize: 12, color: '#7f94b0' }}>
                ALARM LEVEL: {world.alarmLevel} / 3 | TIME: {Math.round(world.elapsedSec)}s
              </div>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 15,
                  fontWeight: 700,
                  color:
                    (currentPlayer?.detectionLevel ?? 0) > 60
                      ? '#ff2a55'
                      : (currentPlayer?.detectionLevel ?? 0) > 25
                        ? '#ffae00'
                        : '#00ff9d',
                }}
              >
                STEALTH AWARENESS: {Math.round(currentPlayer?.detectionLevel ?? 0)}%
              </div>
              <div style={{ fontSize: 11, color: '#7f94b0', marginTop: 4 }}>
                WASD: Move | Shift: Sprint | C: Crouch | E: Interact | F: Light | Esc: Pause
              </div>
            </div>

            <div className="hud-box" style={{ maxWidth: 340 }}>
              <div style={{ fontSize: 12, color: '#ff2a55', fontWeight: 700 }}>
                THE WARDEN ({world.personality})
              </div>
              <div style={{ fontSize: 12, marginTop: 4, color: '#e6f1ff' }}>
                &ldquo;
                {world.recentAnnouncements[world.recentAnnouncements.length - 1]?.text ??
                  'Monitoring facility.'}
                &rdquo;
              </div>
            </div>
          </div>

          {/* Bottom Bar: Voice & Whisper Simulation + Crew Comms */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: 16,
            }}
          >
            <div className="hud-box hud-interactive" style={{ width: 380 }}>
              <div style={{ fontSize: 12, color: '#00f0ff', marginBottom: 6 }}>
                VOICE &amp; PLAN TRANSCRIPTION (WARDEN LISTENING:{' '}
                {settings.aiVoiceAwareness ? 'ON' : 'MUTED'})
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <button
                  className="btn"
                  style={{ padding: '6px 10px', fontSize: 11 }}
                  onClick={async () => {
                    const vm = voiceManagerRef.current;
                    if (!vm) return;
                    if (vm.isListening) {
                      vm.stopTranscription();
                    } else {
                      await vm.requestMicrophone();
                      vm.startTranscription();
                    }
                  }}
                >
                  {voiceManagerRef.current?.isListening ? 'STOP MIC' : 'ENABLE MIC'}
                </button>
                <button
                  className="btn"
                  style={{ padding: '6px 10px', fontSize: 11 }}
                  onClick={() =>
                    updateSettings({ aiVoiceAwareness: !settings.aiVoiceAwareness })
                  }
                >
                  {settings.aiVoiceAwareness ? 'PRIVACY: AI HEARS' : 'PRIVACY: AI DEAF'}
                </button>
                <button
                  className="btn"
                  style={{ padding: '6px 10px', fontSize: 11 }}
                  onClick={() =>
                    updateSettings({ firstPersonCamera: !settings.firstPersonCamera })
                  }
                >
                  CAM: {settings.firstPersonCamera ? '1ST PERSON' : 'TACTICAL 3RD'}
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitVoiceOrPlanTranscript(whisperDraft);
                  setWhisperDraft('');
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  className="input-field"
                  style={{ padding: '6px 8px', fontSize: 12 }}
                  placeholder="Speak or type plan (e.g. 'Go to server room')..."
                  value={whisperDraft}
                  onChange={(e) => setWhisperDraft(e.target.value)}
                />
                <button className="btn" style={{ padding: '6px 10px', fontSize: 11 }} type="submit">
                  WHISPER
                </button>
              </form>
            </div>

            <div className="hud-box hud-interactive" style={{ width: 340 }}>
              <div style={{ fontSize: 12, color: '#00ff9d', marginBottom: 4 }}>
                CREW TEXT CHANNEL
              </div>
              <div
                style={{
                  height: 64,
                  overflowY: 'auto',
                  fontSize: 12,
                  marginBottom: 6,
                  color: '#c8d6e5',
                }}
              >
                {chatMessages.map((m) => (
                  <div key={m.id}>
                    <strong>{m.sender}:</strong> {m.text}
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendChatMessage(chatDraft, exposeChatToWarden);
                  setChatDraft('');
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  className="input-field"
                  style={{ padding: '6px 8px', fontSize: 12 }}
                  placeholder="Transmit crew message..."
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                />
                <button className="btn" style={{ padding: '6px 10px', fontSize: 11 }} type="submit">
                  SEND
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* F. PAUSE MODAL */}
      {paused && screen === 'GAMEPLAY' && (
        <div className="overlay-screen">
          <div className="glass-panel">
            <h2>MISSION PAUSED</h2>
            <div className="btn-grid" style={{ marginTop: 18 }}>
              <button className="btn" onClick={togglePause}>
                RESUME HEIST
              </button>
              <button className="btn" onClick={() => setShowSettings(true)}>
                AUDIO / GRAPHICS / CONTROLS
              </button>
              <button className="btn btn-danger" onClick={leaveMission}>
                ABORT MISSION
              </button>
            </div>
          </div>
        </div>
      )}

      {/* G. MISSION RESULTS SCREEN */}
      {screen === 'RESULTS' && world?.summary && (
        <div className="overlay-screen">
          <div className="glass-panel">
            <h1
              className="title-xl"
              style={{ color: world.summary.success ? '#00ff9d' : '#ff2a55' }}
            >
              {world.summary.success ? 'EXTRACTION SUCCESSFUL' : 'MISSION FAILED'}
            </h1>
            <p className="tagline">{world.summary.reason}</p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 10,
                marginBottom: 18,
              }}
            >
              <div className="hud-box">
                <div style={{ fontSize: 11, color: '#7f94b0' }}>DURATION</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{world.summary.durationSec}s</div>
              </div>
              <div className="hud-box">
                <div style={{ fontSize: 11, color: '#7f94b0' }}>DETECTIONS</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {world.summary.detectionEvents}
                </div>
              </div>
              <div className="hud-box">
                <div style={{ fontSize: 11, color: '#7f94b0' }}>OBJECTIVES</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {world.summary.objectivesCompleted}/{world.summary.totalObjectives}
                </div>
              </div>
              <div className="hud-box">
                <div style={{ fontSize: 11, color: '#7f94b0' }}>TEAM SCORE</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#00f0ff' }}>
                  {world.summary.coordinationScore + world.summary.stealthBonus}
                </div>
              </div>
            </div>

            <div className="hud-box" style={{ maxHeight: 150, overflowY: 'auto', marginBottom: 18 }}>
              <strong style={{ fontSize: 12, color: '#00f0ff' }}>
                WARDEN AI ADAPTATION LOG ({world.summary.wardenAdaptations.length} Countermeasures)
              </strong>
              {world.summary.wardenAdaptations.length === 0 ? (
                <div style={{ fontSize: 12, color: '#7f94b0', marginTop: 6 }}>
                  Ghost Run — The Warden recorded zero countermeasure triggers.
                </div>
              ) : (
                world.summary.wardenAdaptations.map((entry, idx) => (
                  <div key={idx} style={{ fontSize: 12, marginTop: 4 }}>
                    [{entry.timestamp}s] <strong>{entry.action}</strong> — {entry.reason}
                  </div>
                ))
              )}
            </div>

            <div className="btn-grid">
              <button
                className="btn"
                onClick={() =>
                  mode === 'MULTIPLAYER'
                    ? proceedToBriefing()
                    : startSoloOrTraining(mode === 'TRAINING')
                }
              >
                PLAY NEW PROCEDURAL RUN
              </button>
              <button className="btn btn-danger" onClick={leaveMission}>
                RETURN TO MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {showSettings && (
        <div className="overlay-screen" style={{ zIndex: 30 }}>
          <div className="glass-panel">
            <h2>SYSTEM SETTINGS &amp; PRIVACY</h2>
            <div style={{ display: 'grid', gap: 12, margin: '16px 0' }}>
              <label>
                Mouse Sensitivity ({settings.mouseSensitivity.toFixed(1)})
                <input
                  type="range"
                  min="0.3"
                  max="2.5"
                  step="0.1"
                  value={settings.mouseSensitivity}
                  onChange={(e) =>
                    updateSettings({ mouseSensitivity: Number(e.target.value) })
                  }
                  style={{ width: '100%' }}
                />
              </label>
              <label>
                Master Volume ({Math.round(settings.masterVolume * 100)}%)
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={settings.masterVolume}
                  onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                  style={{ width: '100%' }}
                />
              </label>
              <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={settings.aiVoiceAwareness}
                  onChange={(e) => updateSettings({ aiVoiceAwareness: e.target.checked })}
                />
                Allow Warden AI Voice Plan Recognition (never stores raw audio)
              </label>
              <label style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={settings.reducedEffects}
                  onChange={(e) => updateSettings({ reducedEffects: e.target.checked })}
                />
                Reduced Shadows &amp; Effects (Performance Mode)
              </label>
            </div>
            <button className="btn" onClick={() => setShowSettings(false)}>
              SAVE &amp; CLOSE
            </button>
          </div>
        </div>
      )}

      {/* HOW TO PLAY MODAL */}
      {showHowToPlay && (
        <div className="overlay-screen" style={{ zIndex: 30 }}>
          <div className="glass-panel">
            <h2>HOW TO PLAY — THE INFINITE HEIST</h2>
            <ul style={{ lineHeight: 1.7, paddingLeft: 20, margin: '14px 0', fontSize: 14 }}>
              <li>
                <strong>Controls:</strong> Move with <code>W/A/S/D</code>, Sprint with{' '}
                <code>Shift</code> (generates acoustic noise), Crouch with <code>C</code> or{' '}
                <code>Ctrl</code>, Interact with doors/consoles using <code>E</code>, toggle
                Flashlight with <code>F</code>, Ping with <code>G</code>.
              </li>
              <li>
                <strong>The Warden Listens:</strong> If you speak or whisper a room name (e.g.,
                &ldquo;Let&rsquo;s go to the server room&rdquo;), the Warden AI evaluates your plan
                and can redirect Aegis guards or temporarily lock doors along that route.
              </li>
              <li>
                <strong>Heist Sequence:</strong> Find the Level-4 Keycard &rarr; Hack the Security
                Console &rarr; Disable the Vault Laser Grid in the Server Room &rarr; Steal the
                ECHO CORE in the Central Vault &rarr; Escape at the Helipad Extraction Zone.
              </li>
            </ul>
            <button className="btn" onClick={() => setShowHowToPlay(false)}>
              CLOSE MANUAL
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
