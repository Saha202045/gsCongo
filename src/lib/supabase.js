import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = 'https://vfgzykaguaedztzfnhrt.supabase.co'
export const supabaseAnonKey = 'sb_publishable_f3OhjA3CSl0haSodBhJmRQ_U1gkvwQZ'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)