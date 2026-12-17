export function cachedHandler<T>(cache: Map<string, T>, key: string, create: () => T): T {
  const existing = cache.get(key);
  if (existing) {
    return existing;
  }
  const created = create();
  cache.set(key, created);
  return created;
}
