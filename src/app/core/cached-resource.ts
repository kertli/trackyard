import { Signal, computed, inject, resource } from '@angular/core';
import { errorText } from './api';
import { CacheStore } from './cache';

export interface CachedRequest<T> {
  key: string;
  load: () => Promise<T>;
  ttl?: number;
}

export interface CachedResource<T> {
  data: Signal<T | undefined>;
  loading: Signal<boolean>;
  error: Signal<string>;
  reload: () => void;
}

/** `resource()` backed by the cache: known data renders immediately, then refreshes if stale. */
export function cachedResource<T>(request: () => CachedRequest<T> | undefined): CachedResource<T> {
  const cache = inject(CacheStore);
  const current = computed(request);
  const res = resource({
    params: () => {
      cache.version();
      const req = current();
      return req && { ...req };
    },
    loader: ({ params }) => cache.fetch(params.key, params.load, params.ttl),
  });

  return {
    data: computed(() => {
      const req = current();
      if (res.hasValue()) {
        return res.value() as T;
      }
      return req ? cache.peek<T>(req.key) : undefined;
    }),
    loading: res.isLoading,
    error: computed(() => {
      const error = res.error();
      return error ? errorText(error) : '';
    }),
    reload: () => {
      const req = current();
      if (req) {
        cache.invalidate(req.key);
      }
    },
  };
}
