import type { InitResponse, ScoreRequest, ScoreResponse } from '../shared/api';
import type { MetaState } from '../shared/meta';

async function request<T>(path: string, body?: unknown): Promise<T | null> {
  const r = await fetch(
    path,
    body === undefined
      ? undefined
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
  );
  return r.ok ? ((await r.json()) as T) : null;
}

export async function fetchInit(): Promise<InitResponse | null> {
  return request<InitResponse>('/api/init');
}

export async function fetchMeta(): Promise<MetaState | null> {
  return (await request<{ meta: MetaState | null }>('/api/meta'))?.meta ?? null;
}

export async function postScore(
  req: ScoreRequest
): Promise<ScoreResponse | null> {
  return request<ScoreResponse>('/api/score', req);
}

export async function postSpotlight(subreddit: string): Promise<boolean> {
  return (
    (await request('/api/spotlight', {
      kind: 'subreddit',
      value: subreddit,
    })) !== null
  );
}

export async function postUnlock(itemId: string): Promise<MetaState | null> {
  return (
    (await request<{ meta: MetaState }>('/api/unlock', { itemId }))?.meta ??
    null
  );
}

export async function postBrag(): Promise<'ok' | 'already' | 'error'> {
  const r = await fetch('/api/brag', { method: 'POST' });
  return r.ok ? 'ok' : r.status === 409 ? 'already' : 'error';
}
