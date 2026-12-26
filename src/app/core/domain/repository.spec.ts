// Behaviour tests for the local storage adapter (no golden: the source writes the whole state with a clock).
import { describe, it, expect } from 'vitest';
import { LocalRepository, STORAGE_KEY, KeyValueStorage, StateEvents } from './repository';
import { SEED } from './seed.data';

function fakeStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
}
function fakeEvents(): StateEvents & { events: { name: string; detail: unknown }[] } {
  const events: { name: string; detail: unknown }[] = [];
  return { events, dispatch: (name, detail) => events.push({ name, detail }) };
}
const seed = SEED as unknown as { version: number; [k: string]: unknown };
const FIXED = new Date('2026-12-08T10:00:00Z');

describe('local repository', () => {
  it('starts from the seed when nothing is saved', () => {
    const repo = new LocalRepository(seed, fakeStorage(), fakeEvents(), () => FIXED);
    expect(repo.getState()).toEqual(JSON.parse(JSON.stringify(seed)));
  });

  it('an update changes the state, saves it, stamps the time and announces it', () => {
    const storage = fakeStorage();
    const events = fakeEvents();
    const repo = new LocalRepository(seed, storage, events, () => FIXED);
    repo.update(next => { (next as Record<string, unknown>)['marker'] = 'changed'; });
    expect(repo.getState()['marker']).toBe('changed');
    expect(repo.getState()['updatedAt']).toBe(FIXED.toISOString());
    expect(JSON.parse(storage.data[STORAGE_KEY])['marker']).toBe('changed');
    expect(events.events.at(-1)?.name).toBe('maritime:state');
  });

  it('a returned state is a copy: changing it does not change the repository', () => {
    const repo = new LocalRepository(seed, fakeStorage(), fakeEvents(), () => FIXED);
    const copy = repo.getState();
    (copy as Record<string, unknown>)['marker'] = 'outside';
    expect(repo.getState()['marker']).toBeUndefined();
  });

  it('a saved state from another version is ignored', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: JSON.stringify({ version: seed.version + 1, marker: 'old' }) });
    const repo = new LocalRepository(seed, storage, fakeEvents(), () => FIXED);
    expect(repo.getState()['marker']).toBeUndefined();
  });

  it('a corrupt saved state falls back to the seed', () => {
    const storage = fakeStorage({ [STORAGE_KEY]: '{not json' });
    const repo = new LocalRepository(seed, storage, fakeEvents(), () => FIXED);
    expect(repo.getState().version).toBe(seed.version);
  });

  it('reset restores the seed and saves it', () => {
    const storage = fakeStorage();
    const repo = new LocalRepository(seed, storage, fakeEvents(), () => FIXED);
    repo.update(next => { (next as Record<string, unknown>)['marker'] = 'x'; });
    repo.reset();
    expect(repo.getState()['marker']).toBeUndefined();
    expect(JSON.parse(storage.data[STORAGE_KEY])['marker']).toBeUndefined();
  });
});
