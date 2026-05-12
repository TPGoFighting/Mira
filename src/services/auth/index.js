import { createClient } from "@supabase/supabase-js";
import {
  clearAuthToken,
  clearSessionProfile,
  getSessionProfile,
  setAuthToken,
  setSessionProfile,
} from "../../api";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || "";

const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

function buildAvatarUrl(seed) {
  return `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(seed || "Mira")}&backgroundColor=b6e3f4,c0aede,ffd5dc`;
}

function profileFromUser(user, fallback = {}) {
  const metadata = user?.user_metadata || {};
  const email = String(user?.email || fallback.email || "").trim().toLowerCase();
  const name = String(metadata.name || metadata.full_name || fallback.name || email || "Mira").trim();
  const role = String(metadata.role || fallback.role || "").trim();
  const avatarUrl = String(metadata.avatar_url || metadata.avatarUrl || fallback.avatarUrl || "").trim() || buildAvatarUrl(name || email);
  return {
    name,
    email,
    role,
    avatarUrl,
  };
}

function persistSession(session) {
  if (!session?.access_token || !session?.user) {
    clearSessionProfile();
    clearAuthToken();
    return null;
  }

  const profile = profileFromUser(session.user);
  setSessionProfile(profile);
  setAuthToken(session.access_token);
  return profile;
}

export async function restoreAccountSession() {
  if (!supabase) {
    return getSessionProfile();
  }

  const { data, error } = await supabase.auth.getSession();
  if (error) {
    clearSessionProfile();
    clearAuthToken();
    return null;
  }

  const session = data?.session || null;
  if (!session) {
    clearSessionProfile();
    clearAuthToken();
    return null;
  }

  persistSession(session);
  return getSessionProfile();
}

export async function registerAccount({ name, email, password, role, avatarUrl }, { signal } = {}) {
  if (!supabase) {
    throw new Error("Supabase auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }

  const trimmedName = String(name || "").trim();
  const trimmedEmail = String(email || "").trim().toLowerCase();
  const trimmedRole = String(role || "").trim();
  const trimmedAvatarUrl = String(avatarUrl || "").trim();

  const { data, error } = await supabase.auth.signUp({
    email: trimmedEmail,
    password,
    options: {
      data: {
        name: trimmedName,
        full_name: trimmedName,
        role: trimmedRole,
        avatar_url: trimmedAvatarUrl || buildAvatarUrl(trimmedName || trimmedEmail),
      },
    },
    signal,
  });

  if (error) {
    throw new Error(error.message);
  }

  const profile = profileFromUser(data.user, {
    name: trimmedName,
    email: trimmedEmail,
    role: trimmedRole,
    avatarUrl: trimmedAvatarUrl || buildAvatarUrl(trimmedName || trimmedEmail),
  });

  if (data.session) {
    persistSession(data.session);
  } else {
    clearSessionProfile();
    clearAuthToken();
  }

  return {
    profile,
    session: data.session || null,
    needsConfirmation: !data.session,
  };
}

export async function loginAccount({ email, password }, { signal } = {}) {
  if (!supabase) {
    throw new Error("Supabase auth is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }

  const trimmedEmail = String(email || "").trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: trimmedEmail,
    password,
    signal,
  });

  if (error) {
    throw new Error(error.message);
  }

  const profile = profileFromUser(data.user, { email: trimmedEmail });
  if (!data.session) {
    throw new Error("Login succeeded but no session was returned.");
  }

  persistSession(data.session);
  return {
    profile,
    session: data.session,
    needsConfirmation: false,
  };
}

export function getAccountSession() {
  return getSessionProfile();
}

export async function logoutAccount() {
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message);
    }
  }
  clearSessionProfile();
  clearAuthToken();
}

export function getSupabaseClient() {
  return supabase;
}

