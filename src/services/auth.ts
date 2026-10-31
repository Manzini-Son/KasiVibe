/**
 * KasiConnect Authentication & Supabase Integration Service
 * 
 * Password Security Protocol:
 * 1. Passwords are sent over encrypted TLS/HTTPS.
 * 2. Supabase uses one-way salted hashing (Argon2 / Bcrypt) with unique salts per user.
 * 3. Raw passwords never touch database tables or application logs.
 * 
 * Recommended PostgreSQL Schema in Supabase:
 * 
 * -- 1. Profiles Table
 * create table public.profiles (
 *   id uuid references auth.users on delete cascade primary key,
 *   handle text unique not null,
 *   display_name text not null,
 *   avatar_url text,
 *   kasi text not null,
 *   bio text,
 *   created_at timestamp with time zone default timezone('utc'::text, now()) not null
 * );
 * 
 * -- 2. Follows Table ("Mlandele")
 * create table public.follows (
 *   follower_id uuid references auth.users on delete cascade,
 *   following_id uuid references auth.users on delete cascade,
 *   created_at timestamp with time zone default timezone('utc'::text, now()) not null,
 *   primary key (follower_id, following_id)
 * );
 * 
 * -- 3. Row Level Security (RLS)
 * alter table public.profiles enable row level security;
 * alter table public.follows enable row level security;
 * 
 * create policy "Public profiles are viewable by everyone" on public.profiles for select using (true);
 * create policy "Users can update their own profile" on public.profiles for update using (auth.uid() = id);
 * create policy "Follows are viewable by everyone" on public.follows for select using (true);
 * create policy "Authenticated users can follow/mlandele" on public.follows for insert with check (auth.uid() = follower_id);
 * create policy "Authenticated users can unfollow" on public.follows for delete using (auth.uid() = follower_id);
 */

export type { AuthUser } from '../types';

export const SUPABASE_CONFIG = {
  url: process.env.EXPO_PUBLIC_SUPABASE_URL || '',
  anonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
};

export const isSupabaseConfigured = (): boolean => {
  return Boolean(SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey);
};

export const sanitizeHandle = (raw: string): string => {
  return raw.replace(/^@/, '').trim().toLowerCase();
};
