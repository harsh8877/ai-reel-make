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

    const email = (decoded.email ?? `${decoded.uid}@no-email.local`).toLowerCase();
    const displayName =
      typeof decoded.name === "string" && decoded.name.trim().length > 0
        ? decoded.name.trim()
        : undefined;

    const adminEmailSet = new Set(
      env.ADMIN_EMAILS.split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    );
    const shouldBootstrapAdmin = adminEmailSet.has(email);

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
          ...(shouldBootstrapAdmin ? { role: "admin" } : {}),
        },
      },
      { new: true, upsert: true }
    );

    if (user.isBlocked) {
      next(
        new AppError(
          403,
          "USER_BLOCKED",
          user.blockedReason ||
            "Your account has been suspended by an administrator. Contact support if you believe this is a mistake."
        )
      );
      return;
    }

    req.authUser = {
      userId: user._id,
      firebaseUid: decoded.uid,
      email: user.email,
      displayName: user.displayName ?? undefined,
      role: user.role === "admin" ? "admin" : "user",
    };

    next();
  } catch (err) {
    next(err);
  }
};

/**
 * Role guard ensuring only authenticated administrators can access `/api/admin/*`.
 */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.authUser || req.authUser.role !== "admin") {
    next(new AppError(403, "ADMIN_REQUIRED", "Administrator privileges are required."));
    return;
  }
  next();
};
