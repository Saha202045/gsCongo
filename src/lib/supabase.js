import { createClient } from '@supabase/supabase-js'

// ⚠️ REMPLACE ces valeurs par TES vraies clés de Supabase
const supabaseUrl = 'https://vrwxsqvfpqeekyqhdpxq.supabase.co'  // ← TON Project URL
const supabaseKey = 'sb_publishable_I0uEZhKQ5k7kk6AICid-mw_jzLtRZSp'        // ← TA anon public key

export const supabase = createClient(supabaseUrl, supabaseKey)