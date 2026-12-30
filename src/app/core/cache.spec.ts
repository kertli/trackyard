import { TestBed } from '@angular/core/testing';
import { CacheStore } from './cache';

describe('CacheStore', () => {
  let cache: CacheStore;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    cache = TestBed.inject(CacheStore);
  });

  it('asks once for concurrent and fresh reads', async () => {
    const load = vi.fn().mockResolvedValue('a');
    await Promise.all([cache.fetch('k', load), cache.fetch('k', load)]);
    await cache.fetch('k', load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps the old value visible but refetches after invalidation', async () => {
    await cache.fetch('issue:A-1', async () => 'old');
    cache.invalidate('issue:');
    expect(cache.peek('issue:A-1')).toBe('old');
    expect(await cache.fetch('issue:A-1', async () => 'new')).toBe('new');
  });

  it('does not store a response that was invalidated while loading', async () => {
    let finish!: (value: string) => void;
    const slow = cache.fetch('k', () => new Promise<string>((resolve) => (finish = resolve)));
    cache.invalidate('k');
    finish('outdated');
    await slow;
    expect(cache.peek('k')).toBeUndefined();
  });
});
