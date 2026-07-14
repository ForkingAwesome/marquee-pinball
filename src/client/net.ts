// Thin API client. Fails soft: when running standalone (local vite, no Devvit
// server) every call resolves to null and the game stays fully playable.
import type { InitResponse, ScoreRequest, ScoreResponse } from '../shared/api';
import type { MetaState } from '../shared/meta';

export async function fetchInit(): Promise<InitResponse | null> {
  try {
    const r = await fetch('/api/init');
    if (!r.ok) return null;
    const j = (await r.json()) as InitResponse;
    return j.type === 'init' ? j : null;
  } catch {
    return null;
  }
}

export async function postSpotlight(subreddit: string): Promise<boolean> {
  try {
    const r = await fetch('/api/spotlight', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'subreddit', value: subreddit }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function postBrag(): Promise<'ok' | 'already' | 'error'> {
  try {
    const r = await fetch('/api/brag', { method: 'POST' });
    if (r.ok) return 'ok';
    if (r.status === 409) return 'already';
    return 'error';
  } catch {
    return 'error';
  }
}

export async function postScore(req: ScoreRequest): Promise<ScoreResponse | null> {
  try {
    const r = await fetch('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as ScoreResponse;
    return j.type === 'score' ? j : null;
  } catch {
    return null;
  }
}

export async function fetchMeta(): Promise<MetaState | null> {
  try {
    const r = await fetch('/api/meta');
    if (!r.ok) return null;
    const j = (await r.json()) as { meta: MetaState | null };
    return j.meta;
  } catch {
    return null;
  }
}

export async function postUnlock(itemId: string): Promise<MetaState | null> {
  try {
    const r = await fetch('/api/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId }),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { meta: MetaState };
    return j.meta;
  } catch {
    return null;
  }
}
