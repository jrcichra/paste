// In-memory stand-in for the KV namespace, with hooks to simulate failures.
export type Entry = { value: ArrayBuffer; metadata?: unknown; ttl?: number };

export function fakeKV(opts: { onGet?: (key: string) => boolean | void; onPut?: () => void } = {}) {
  const store = new Map<string, Entry>();
  const calls = { get: 0, put: 0, delete: 0 };
  const kv = {
    async get(key: string, type?: string) {
      calls.get++;
      if (opts.onGet?.(key)) return type === "stream" ? new Blob(["x"]).stream() : new ArrayBuffer(1);
      const e = store.get(key);
      if (!e) return null;
      if (type === "arrayBuffer") return e.value.slice(0);
      if (type === "stream") return new Blob([e.value]).stream();
      return new TextDecoder().decode(e.value);
    },
    async getWithMetadata(key: string, type?: string) {
      calls.get++;
      const e = store.get(key);
      if (!e) return { value: null, metadata: null };
      return { value: type === "arrayBuffer" ? e.value.slice(0) : new TextDecoder().decode(e.value), metadata: e.metadata ?? null };
    },
    async put(key: string, value: ArrayBuffer, o?: { expirationTtl?: number; metadata?: unknown }) {
      calls.put++;
      opts.onPut?.();
      store.set(key, { value, metadata: o?.metadata, ttl: o?.expirationTtl });
    },
    async delete(key: string) {
      calls.delete++;
      store.delete(key);
    },
  };
  return { kv, store, env: { PASTE: kv } as any, calls };
}

export const ORIGIN = "https://paste.test";
export const ID = "quiet-otter-lamp-river";
export const UUID = "123e4567-e89b-12d3-a456-426614174000";
export const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
