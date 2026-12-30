"use client";

import { create } from "zustand";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  getFirebaseClientAuth,
  googleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase";

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Please try again.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/operation-not-allowed":
      return "Email/Password sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Google sign-in popup was closed before completing.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection and try again.";
    default:
      return err instanceof Error ? err.message : "Authentication failed.";
  }
}

interface AuthStoreState {
  user: FirebaseUser | null;
  loading: boolean;
  configured: boolean;
  error: string | null;
  initialized: boolean;
  clearError: () => void;
  initAuthListener: () => () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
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

  clearError: () => set({ error: null }),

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

  signInWithEmail: async (email, password) => {
    if (!isFirebaseConfigured()) {
      throw new Error("Set NEXT_PUBLIC_FIREBASE_* variables before signing in.");
    }
    set({ error: null });
    try {
      const auth = getFirebaseClientAuth();
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const message = formatFirebaseAuthError(err);
      set({ error: message });
      throw new Error(message);
    }
  },

  signUpWithEmail: async (name, email, password) => {
    if (!isFirebaseConfigured()) {
      throw new Error("Set NEXT_PUBLIC_FIREBASE_* variables before creating an account.");
    }
    set({ error: null });
    try {
      const auth = getFirebaseClientAuth();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const trimmedName = name.trim();
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
        // Refresh ID token so the Express backend receives decoded.name immediately
        await cred.user.getIdToken(true);
      }
      set({ user: cred.user, error: null });
    } catch (err) {
      const message = formatFirebaseAuthError(err);
      set({ error: message });
      throw new Error(message);
    }
  },

  resetPassword: async (email) => {
    if (!isFirebaseConfigured()) {
      throw new Error("Firebase is not configured yet.");
    }
    set({ error: null });
    try {
      const auth = getFirebaseClientAuth();
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const message = formatFirebaseAuthError(err);
      set({ error: message });
      throw new Error(message);
    }
  },

  signInWithGoogle: async () => {
    if (!isFirebaseConfigured()) {
      const msg = "Set NEXT_PUBLIC_FIREBASE_* variables before signing in.";
      set({ error: msg });
      throw new Error(msg);
    }
    set({ error: null });
    try {
      const auth = getFirebaseClientAuth();
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = formatFirebaseAuthError(err);
      set({ error: message });
      throw new Error(message);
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
