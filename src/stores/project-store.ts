"use client";

import { create } from "zustand";
import type { ApiClip, ApiProject } from "@/types/reel";

interface ProjectStoreState {
  projects: ApiProject[];
  clips: ApiClip[];
  setProjects: (projects: ApiProject[]) => void;
  setClips: (clips: ApiClip[]) => void;
  upsertProject: (project: ApiProject) => void;
  removeProject: (projectId: string) => void;
  upsertClip: (clip: ApiClip) => void;
  removeClip: (clipId: string) => void;
}

/**
 * Clean client cache populated exclusively from the real Express API.
 * Zero hardcoded seed or mock records.
 */
export const useProjectStore = create<ProjectStoreState>((set) => ({
  projects: [],
  clips: [],
  setProjects: (projects) => set({ projects }),
  setClips: (clips) => set({ clips }),
  upsertProject: (project) =>
    set((state) => ({
      projects: [project, ...state.projects.filter((p) => p._id !== project._id)],
    })),
  removeProject: (projectId) =>
    set((state) => ({
      projects: state.projects.filter((p) => p._id !== projectId),
      clips: state.clips.filter((c) => c.projectId !== projectId),
    })),
  upsertClip: (clip) =>
    set((state) => ({
      clips: [clip, ...state.clips.filter((c) => c._id !== clip._id)],
    })),
  removeClip: (clipId) =>
    set((state) => ({
      clips: state.clips.filter((c) => c._id !== clipId),
    })),
}));
