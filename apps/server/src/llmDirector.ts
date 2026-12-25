import {
  DirectorActionSchema,
  DirectorDecision,
  GameWorldState,
  OfflineScriptedDirector,
} from '@infinite-heist/shared';

export async function evaluateWithOptionalLLM(
  state: GameWorldState,
  offlineDirector: OfflineScriptedDirector
): Promise<DirectorDecision> {
  const mode = process.env.AI_DIRECTOR_MODE ?? 'offline';
  const apiKey = process.env.AI_API_KEY;
  const baseUrl = process.env.AI_BASE_URL ?? 'https://api.openai.com/v1';
  const model = process.env.AI_MODEL ?? 'gpt-4o-mini';
  const timeoutMs = Number(process.env.AI_TIMEOUT_MS ?? 3500);

  if (mode === 'offline' || !apiKey) {
    return offlineDirector.decide(state);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const compactSummary = {
      personality: state.personality,
      elapsedSec: Math.round(state.elapsedSec),
      alarmLevel: state.alarmLevel,
      objectives: state.objectives,
      recentInterceptedSpeech: offlineDirector.memory.recentTranscripts.slice(-3),
      recentNoises: offlineDirector.memory.recentNoises.slice(-3),
      guards: state.guards.map((g) => ({
        id: g.id,
        room: g.currentRoom,
        state: g.state,
      })),
      unlockedDoors: state.doors
        .filter((d) => d.state !== 'LOCKED')
        .map((d) => ({ id: d.id, from: d.fromRoom, to: d.toRoom })),
    };

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are THE WARDEN, an AI security director in a stealth heist game. Return ONLY valid JSON matching { "action": "LOCK_DOOR"|"REDIRECT_GUARD"|"INVESTIGATE_NOISE"|"ACTIVATE_CAMERA"|"TRIGGER_FALSE_ALARM"|"START_LOCKDOWN"|"ISSUE_ANNOUNCEMENT"|"NO_OP", "targetId"?: string, "destinationRoom"?: string, "reason": string, "announcement"?: string }.',
          },
          {
            role: 'user',
            content: JSON.stringify(compactSummary),
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return offlineDirector.decide(state);
    }

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const rawContent = data.choices?.[0]?.message?.content;
    if (!rawContent) {
      return offlineDirector.decide(state);
    }

    const parsedJson = JSON.parse(rawContent);
    const validated = DirectorActionSchema.safeParse(parsedJson);
    if (!validated.success) {
      return offlineDirector.decide(state);
    }
    return validated.data;
  } catch {
    // Graceful timeout or network error fallback
    return offlineDirector.decide(state);
  } finally {
    clearTimeout(timer);
  }
}
