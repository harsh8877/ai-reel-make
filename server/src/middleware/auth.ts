import type { RequestHandler } from "express";
import { getFirebaseAuth } from "../config/firebase.js";
import { env } from "../config/env.js";
import { getNextCreditCycleDate, getNextUtcMidnight, User } from "../models/User.js";
import { AppError } from "./error-handler.js";

/**
 * Verifies the Firebase Auth ID token from `Authorization: Bearer <token>`,
 * ensures a corresponding MongoDB User exists, and binds `req.authUser`.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      next(
        new AppError(
          401,
          "UNAUTHORIZED",
          "Missing or malformed Authorization Bearer token"
        )
      );
      return;
    }

    const idToken = authHeader.slice("Bearer ".length).trim();
    if (!idToken) {
      next(new AppError(401, "UNAUTHORIZED", "Empty Firebase ID token"));
      return;
    }

    let decoded;
    try {
      decoded = await getFirebaseAuth().verifyIdToken(idToken, true);
    } catch {
      next(new AppError(401, "INVALID_TOKEN", "Invalid or expired Firebase ID token"));
      return;
    }

    const email = decoded.email ?? `${decoded.uid}@no-email.local`;
    const displayName =
      typeof decoded.name === "string" && decoded.name.trim().length > 0
        ? decoded.name.trim()
        : undefined;

    const user = await User.findOneAndUpdate(
      { firebaseUid: decoded.uid },
      {
        $setOnInsert: {
          firebaseUid: decoded.uid,
          plan: "free",
          creditsBalance: env.FREE_MONTHLY_CREDITS,
          creditsResetAt: getNextCreditCycleDate(),
          dailyUploadCount: 0,
          dailyResetAt: getNextUtcMidnight(),
        },
        $set: {
          email,
          ...(displayName ? { displayName } : {}),
        },
      },
      { new: true, upsert: true }
    );

    req.authUser = {
      userId: user._id,
      firebaseUid: decoded.uid,
      email: user.email,
      displayName: user.displayName ?? undefined,
    };

    next();
  } catch (err) {
    next(err);
  }
};
