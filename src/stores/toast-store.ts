"use client";

import { create } from "zustand";

export type ToastVariant = "default" | "success" | "warning" | "error" | "loading";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
  dismissible: boolean;
  action?: {
    label: string;
    onClick: () => void;
  };
  createdAt: number;
}

export type ToastInput = Omit<ToastItem, "id" | "createdAt" | "variant" | "durationMs" | "dismissible"> & {
  id?: string;
  variant?: ToastVariant;
  durationMs?: number;
  dismissible?: boolean;
};

interface ToastStoreState {
  toasts: ToastItem[];
  addToast: (input: ToastInput) => string;
  updateToast: (id: string, patch: Partial<Omit<ToastItem, "id" | "createdAt">>) => void;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

let toastCounter = 0;

function generateToastId(): string {
  toastCounter += 1;
  return `rc-toast-${Date.now()}-${toastCounter}`;
}

export const useToastStore = create<ToastStoreState>((set) => ({
  toasts: [],
  addToast: (input) => {
    const id = input.id ?? generateToastId();
    const variant = input.variant ?? "default";
    const defaultDuration = variant === "loading" ? 0 : 4200;

    const item: ToastItem = {
      id,
      title: input.title,
      description: input.description,
      variant,
      durationMs: input.durationMs ?? defaultDuration,
      dismissible: input.dismissible ?? true,
      action: input.action,
      createdAt: Date.now(),
    };

    set((state) => ({
      toasts: [...state.toasts.filter((t) => t.id !== id), item].slice(-5),
    }));

    return id;
  },
  updateToast: (id, patch) => {
    set((state) => ({
      toasts: state.toasts.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  },
  dismissToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    }));
  },
  clearToasts: () => {
    set({ toasts: [] });
  },
}));

/**
 * Imperative toast API usable from any client component or store.
 */
export function toast(input: ToastInput): string {
  return useToastStore.getState().addToast(input);
}

toast.success = (title: string, description?: string) =>
  toast({ title, description, variant: "success" });

toast.warning = (title: string, description?: string) =>
  toast({ title, description, variant: "warning" });

toast.error = (title: string, description?: string) =>
  toast({ title, description, variant: "error" });

toast.loading = (title: string, description?: string) =>
  toast({ title, description, variant: "loading", durationMs: 0 });

toast.dismiss = (id: string) => {
  useToastStore.getState().dismissToast(id);
};

toast.update = (id: string, patch: Partial<Omit<ToastItem, "id" | "createdAt">>) => {
  useToastStore.getState().updateToast(id, patch);
};
