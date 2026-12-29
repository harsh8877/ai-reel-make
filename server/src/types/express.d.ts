import type { Types } from "mongoose";

export interface AuthenticatedUser {
  userId: Types.ObjectId;
  firebaseUid: string;
  email: string;
  displayName?: string;
  role: "user" | "admin";
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
      requestId?: string;
    }
  }
}

export {};
