"use client";

import { create } from "zustand";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  getFirebaseClientAuth,
  googleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase";

interface AuthStoreState {
  user: FirebaseUser | null;
  loading: boolean;
  configured: boolean;
  error: string | null;
  initialized: boolean;
  initAuthListener: () => () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  user: null,
  loading: true,
  configured: true,
  error: null,
  initialized: false,

  initAuthListener: () => {
    if (!isFirebaseConfigured()) {
      set({
        user: null,
        loading: false,
        configured: false,
        initialized: true,
        error: "Firebase client environment variables are missing.",
      });
      return () => undefined;
    }

    const auth = getFirebaseClientAuth();
    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        set({
          user: nextUser,
          loading: false,
          configured: true,
          initialized: true,
          error: null,
        });
      },
      (err) => {
        set({
          loading: false,
          initialized: true,
          error: err.message,
        });
      }
    );

    return unsubscribe;
  },

  signInWithGoogle: async () => {
    if (!isFirebaseConfigured()) {
      set({ error: "Set NEXT_PUBLIC_FIREBASE_* variables before signing in." });
      return;
    }
    set({ loading: true, error: null });
    try {
      const auth = getFirebaseClientAuth();
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : "Google sign-in failed.",
      });
      throw err;
    }
  },

  signOutUser: async () => {
    if (!isFirebaseConfigured()) return;
    const auth = getFirebaseClientAuth();
    await signOut(auth);
    set({ user: null, error: null });
  },

  getIdToken: async (forceRefresh = false) => {
    const current = get().user;
    if (!current) {
      throw new Error("You must be signed in to call the API.");
    }
    return current.getIdToken(forceRefresh);
  },
}));
