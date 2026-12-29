import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { runDatabaseBackup } from "../services/backup.js";

async function main() {
  await connectDatabase();
  try {
    const entry = await runDatabaseBackup({ triggeredBy: "cli" });
    console.log(
      `[backup] Snapshot uploaded to R2: ${entry.r2Key} (${entry.sizeBytes} bytes)`
    );
  } finally {
    await disconnectDatabase();
  }
}

main().catch((err) => {
  console.error("[backup] Fatal error:", err);
  process.exit(1);
});
