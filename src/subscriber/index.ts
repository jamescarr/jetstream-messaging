import { v4 as uuidv4 } from "uuid";
import {
  createNatsConnection,
  setupJetStream,
  ensureStream,
  ensureConsumer,
  encode,
  decode,
} from "../shared/nats.js";
import { createDbPool, insertTrashedFile, closeDbPool } from "../db/index.js";
import {
  FileDeletedEvent,
  FilePlacedInTrashEvent,
  isFileDeletedEvent,
} from "../events/index.js";

const NATS_URL = process.env.NATS_URL || "nats://localhost:4222";
const STREAM_NAME = "FILE_EVENTS";
const INPUT_SUBJECT = "files.deleted";
const OUTPUT_SUBJECT = "files.trashed";
const CONSUMER_NAME = "trash-processor";

// Trash retention period (30 days)
const TRASH_RETENTION_DAYS = 30;

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432", 10),
  database: process.env.DB_NAME || "filetrash",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
};

function calculateExpiresAt(trashedAt: Date): Date {
  const expires = new Date(trashedAt);
  expires.setDate(expires.getDate() + TRASH_RETENTION_DAYS);
  return expires;
}

async function main() {
  console.log("🚀 File Trash Subscriber starting...");
  console.log(`📡 Connecting to NATS at ${NATS_URL}`);
  console.log(`🗄️  Connecting to PostgreSQL at ${dbConfig.host}:${dbConfig.port}`);

  // Initialize connections
  const nc = await createNatsConnection({ servers: [NATS_URL] });
  const { jsm, js } = await setupJetStream(nc);
  const pool = await createDbPool(dbConfig);

  // Ensure streams and consumers exist
  await ensureStream(jsm, STREAM_NAME, ["files.>"]);
  await ensureConsumer(jsm, STREAM_NAME, CONSUMER_NAME, INPUT_SUBJECT);

  console.log(`✅ Subscriber ready. Listening for FileDeletedEvent on "${INPUT_SUBJECT}"`);

  // Get consumer for processing messages
  const consumer = await js.consumers.get(STREAM_NAME, CONSUMER_NAME);

  // Process messages
  const processMessages = async () => {
    const messages = await consumer.consume();

    for await (const msg of messages) {
      try {
        const event = decode<unknown>(msg.data);

        if (!isFileDeletedEvent(event)) {
          console.warn("⚠️  Received non-FileDeletedEvent message, skipping");
          msg.ack();
          continue;
        }

        console.log(
          `📥 Received FileDeletedEvent: ${event.eventId.substring(0, 8)}... ` +
          `(file: ${event.data.fileName}, user: ${event.data.userId.substring(0, 8)}...)`
        );

        // Record in database
        const trashedAt = new Date(event.data.deletedAt);
        const expiresAt = calculateExpiresAt(trashedAt);
        const trashId = uuidv4();

        const trashedFile = await insertTrashedFile(pool, {
          id: trashId,
          file_id: event.data.fileId,
          file_name: event.data.fileName,
          file_path: event.data.filePath,
          file_size: event.data.fileSize,
          mime_type: event.data.mimeType,
          user_id: event.data.userId,
          trashed_at: trashedAt,
          expires_at: expiresAt,
          original_event_id: event.eventId,
        });

        console.log(
          `💾 Stored in trashed_files table: ${trashedFile.id.substring(0, 8)}...`
        );

        // Emit FilePlacedInTrashEvent
        const trashEvent: FilePlacedInTrashEvent = {
          eventId: uuidv4(),
          eventType: "FilePlacedInTrashEvent",
          timestamp: new Date().toISOString(),
          data: {
            trashId,
            fileId: event.data.fileId,
            fileName: event.data.fileName,
            filePath: event.data.filePath,
            fileSize: event.data.fileSize,
            mimeType: event.data.mimeType,
            userId: event.data.userId,
            trashedAt: trashedAt.toISOString(),
            expiresAt: expiresAt.toISOString(),
            originalEventId: event.eventId,
          },
        };

        const ack = await js.publish(OUTPUT_SUBJECT, encode(trashEvent));
        console.log(
          `📤 Published FilePlacedInTrashEvent: ${trashEvent.eventId.substring(0, 8)}... ` +
          `[seq: ${ack.seq}]`
        );

        // Acknowledge the message
        msg.ack();
        console.log("✅ Message processed successfully\n");
      } catch (error) {
        console.error("❌ Error processing message:", error);
        // Negative acknowledge to retry
        msg.nak();
      }
    }
  };

  // Start processing
  processMessages().catch((error) => {
    console.error("💥 Error in message processing loop:", error);
  });

  // Graceful shutdown
  const shutdown = async () => {
    console.log("\n🛑 Shutting down subscriber...");
    await nc.drain();
    await closeDbPool();
    console.log("👋 Subscriber shutdown complete");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error("💥 Fatal error:", error);
  process.exit(1);
});

