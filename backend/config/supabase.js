const { createClient } = require("@supabase/supabase-js");

let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_KEY) {
  supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
  );
  console.log('[Supabase] Client initialized for legacy migration');
} else {
  console.log('[Supabase] No credentials provided — module exports null');
}

module.exports = supabase;