// src/supabaseClient.js
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const NOT_CONFIGURED_MSG =
  "Supabase connection is not configured (missing REACT_APP_SUPABASE_URL / REACT_APP_SUPABASE_ANON_KEY).";

const createMockSupabase = () => {
  const createQueryBuilder = (isSingle = false, isMutation = false) => {
    const builder = {
      select: () => builder,
      insert: () => createQueryBuilder(isSingle, true),
      update: () => createQueryBuilder(isSingle, true),
      upsert: () => createQueryBuilder(isSingle, true),
      delete: () => createQueryBuilder(isSingle, true),
      eq: () => builder,
      neq: () => builder,
      in: () => builder,
      order: () => builder,
      limit: () => builder,
      single: () => createQueryBuilder(true, isMutation),
      maybeSingle: () => createQueryBuilder(true, isMutation),
      then: (resolve) => {
        const result = isMutation
          ? { data: null, error: new Error(NOT_CONFIGURED_MSG) }
          : { data: isSingle ? null : [], error: null };
        return Promise.resolve(result).then(resolve);
      },
    };
    return builder;
  };

  const mockChannel = {
    on: () => mockChannel,
    subscribe: (callback) => {
      if (typeof callback === "function") {
        Promise.resolve().then(() => callback("CHANNEL_ERROR"));
      }
      return mockChannel;
    },
    unsubscribe: () => Promise.resolve("ok"),
  };

  return {
    from: () => createQueryBuilder(false, false),
    channel: () => mockChannel,
    removeChannel: () => Promise.resolve("ok"),
    storage: {
      from: () => ({
        upload: async () => ({
          data: null,
          error: new Error(NOT_CONFIGURED_MSG),
        }),
        getPublicUrl: () => ({ data: { publicUrl: "" } }),
      }),
    },
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
      signOut: async () => ({ error: null }),
    },
  };
};

if (process.env.NODE_ENV === "development" && !isSupabaseConfigured) {
  console.warn("⚠️ Supabase env vars missing — using fallback mode + REST API sync");
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
      global: {
        headers: {
          "X-Client-Info": "bgmi-esports-app",
        },
      },
    })
  : createMockSupabase();
