/**
 * Supabase istemcisi — kaldırıldı. Yerel dosya tabanlı kimlik doğrulama kullanılıyor.
 * supabaseConfigured() her zaman false döner; createClient() işlevsiz bir stub döner.
 */

export function supabaseConfigured(): boolean {
  return false;
}

export function createClient() {
  return {
    from: () => ({
      insert: async () => ({ error: null, data: null }),
      select: async () => ({ error: null, data: [] }),
      update: async () => ({ error: null, data: null }),
      delete: async () => ({ error: null, data: null }),
      eq: () => ({}),
      single: async () => ({ error: null, data: null }),
    }),
    auth: {
      signInWithOAuth: async () => ({ error: null, data: null }),
      signInWithPassword: async () => ({ error: null, data: null }),
      signUp: async () => ({ error: null, data: null }),
      resetPasswordForEmail: async () => ({ error: null, data: null }),
    },
    rpc: async () => ({ error: null, data: null }),
  } as any;
}
