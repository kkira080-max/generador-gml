import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Mock client to prevent crashes if credentials are missing
const mockSupabase = {
  disabled: true,
  rpc: () => Promise.resolve({ data: null, error: new Error("Missing Supabase credentials") }),
  from: () => ({
    select: () => ({
      eq: () => ({
        single: () => Promise.resolve({ data: null, error: new Error("Missing Supabase credentials") })
      })
    })
  })
};

// Local work must not increment the public site's counters.
const localDevelopment = import.meta.env.DEV || ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname);
export const supabase = (!localDevelopment && supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http'))
  ? createClient(supabaseUrl, supabaseAnonKey)
  : mockSupabase;
