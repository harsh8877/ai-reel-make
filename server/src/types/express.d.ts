import type { Types } from "mongoose";

export interface AuthenticatedUser {
  userId: Types.ObjectId;
  firebaseUid: string;
  email: string;
  displayName?: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export {};
