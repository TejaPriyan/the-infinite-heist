# THE INFINITE HEIST

> **"The building is listening. The building is learning. Don't let it hear your plan."**

**Live Game (Solo & Training):** [tejapriyan-infinite-heist.vercel.app](https://tejapriyan-infinite-heist.vercel.app/)

[![CI](https://github.com/TejaPriyan/the-infinite-heist/actions/workflows/ci.yml/badge.svg)](https://github.com/TejaPriyan/the-infinite-heist/actions/workflows/ci.yml)

A 3D cooperative stealth-heist browser game for 1–4 players powered by **THE WARDEN**, an adaptive AI Game Director that observes player patterns, intercepts spoken or whispered plans, and dynamically adapts facility security within verified fairness rules.

## Implemented Features

- **11-Room 3D Facility**: Exterior Service Entrance, Security Checkpoint, Main Lobby, West & East Corridors, Ventilation Ducts, Security Control Room, Quantum Server Wing, Photonic Research Lab, Central Echo Vault, and Helipad Extraction Zone.
- **Deterministic Shared Simulation (`packages/shared`)**: Collision resolution, 2D/3D AABB line-of-sight raycasting, door states, and 7-state Guard AI (`PATROL`, `SUSPICIOUS`, `INVESTIGATE`, `ALERTED`, `PURSUE`, `SEARCH`, `RETURN_TO_PATROL`).
- **BFS-Verified Procedural Replayability**: Seeded generator randomizes entry points, keycards, consoles, and vault codes while proving solvability before mission launch.
- **The Warden (AI Game Director)**: Works 100% offline with zero API keys via `OfflineScriptedDirector` (`THE_OBSERVER`, `THE_INTERROGATOR`, `THE_HUNTER`), plus optional server-side OpenAI-compatible LLM integration with strict Zod validation and timeout fallback.
- **Authoritative 20Hz Multiplayer (`apps/server`)**: Express + Socket.IO room sessions (1–4 players), room-scoped WebRTC signaling, text chat, and whisper interception.

## Quick Start

```bash
npm install
cp .env.example .env
npm test
npm run dev
```

*Note: **PLAY SOLO** and **TRAINING SIMULATION** run the complete simulation locally in your browser without needing the backend server.*

## License

MIT © 2026 Teja Priyan
