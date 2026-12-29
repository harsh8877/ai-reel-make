import admin from "firebase-admin";
import { env } from "./env.js";

let initialized = false;

export function getFirebaseAuth(): admin.auth.Auth {
  if (!initialized && admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        // Normalize escaped newlines loaded from .env files
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      }),
    });
    initialized = true;
  }

  return admin.auth();
}
