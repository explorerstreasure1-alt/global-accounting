/**
 * Supabase sunucu istemcisi — kaldırıldı. Yerel dosya tabanlı sistem kullanılıyor.
 * createClient() işlevsiz bir stub döner.
 */

export async function createClient() {
  return {
    from: () => ({
      select: async () => ({ error: null, data: [] }),
      insert: async () => ({ error: null, data: null }),
      update: async () => ({ error: null, data: null }),
      delete: async () => ({ error: null, data: null }),
      eq: () => ({}),
    }),
    rpc: async () => ({ error: null, data: null }),
  } as any;
}
