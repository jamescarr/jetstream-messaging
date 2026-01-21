/**
 * Analytics Service
 * 
 * PATTERN: Content-Based Router + Message Filter
 * 
 * This service demonstrates two patterns:
 * 
 * 1. MESSAGE FILTER: Uses a wildcard subject (files.>) to receive ALL
 *    file events, not just deletions. JetStream filters at the broker level.
 * 
 * 2. CONTENT-BASED ROUTER: Routes messages to different handlers based
 *    on the eventType field in the message payload.
 * 
 * In a real system, this might feed a data warehouse, update dashboards,
 * or trigger alerts based on patterns in the data.
 */

import {
  createNatsConnection,
  setupJetStream,
  ensureStream,
  ensureConsumer,
  decode,
} from "../shared/nats.js";
import {
  FileDeletedEvent,
  FilePlacedInTrashEvent,
  isFileDeletedEvent,
} from "../events/index.js";

const NATS_URL = process.env.NATS_URL || "nats://localhost:4222";
const STREAM_NAME = "FILE_EVENTS";
const FILTER_SUBJECT = "files.>"; // Wildcard - receives ALL file events
const CONSUMER_NAME = "analytics-service";

// Simple in-memory stats (in reality, this would be a time-series DB)
const stats = {
  deletions: 0,
  trashed: 0,
  totalBytesDeleted: 0,
  byUser: new Map<string, number>(),
  byMimeType: new Map<string, number>(),
};

function isFilePlacedInTrashEvent(obj: unknown): obj is FilePlacedInTrashEvent {
  if (typeof obj !== "object" || obj === null) return false;
  const event = obj as Record<string, unknown>;
  return event.eventType === "FilePlacedInTrashEvent";
}

function handleFileDeleted(event: FileDeletedEvent) {
  stats.deletions++;
  stats.totalBytesDeleted += event.data.fileSize;

  // Track by user
  const userCount = stats.byUser.get(event.data.userId) || 0;
  stats.byUser.set(event.data.userId, userCount + 1);

  // Track by mime type
  const mimeCount = stats.byMimeType.get(event.data.mimeType) || 0;
  stats.byMimeType.set(event.data.mimeType, mimeCount + 1);

  console.log(
    `📊 [FileDeleted] user=${event.data.userId.substring(0, 8)}... ` +
    `file=${event.data.fileName} size=${formatBytes(event.data.fileSize)}`
  );
}

function handleFileTrashed(event: FilePlacedInTrashEvent) {
  stats.trashed++;
  console.log(
    `📊 [FileTrashed] trashId=${event.data.trashId.substring(0, 8)}... ` +
    `expires=${event.data.expiresAt}`
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function printStats() {
  console.log("");
  console.log("╔════════════════════════════════════════════════════════════╗");
  console.log("║                    ANALYTICS SUMMARY                       ║");
  console.log("╠════════════════════════════════════════════════════════════╣");
  console.log(`║  Total Deletions:     ${String(stats.deletions).padEnd(36)}║`);
  console.log(`║  Total Trashed:       ${String(stats.trashed).padEnd(36)}║`);
  console.log(`║  Total Bytes Deleted: ${formatBytes(stats.totalBytesDeleted).padEnd(36)}║`);
  console.log("╠════════════════════════════════════════════════════════════╣");
  console.log("║  Deletions by User:                                        ║");
  for (const [userId, count] of stats.byUser) {
    console.log(`║    ${userId.substring(0, 8)}...: ${String(count).padEnd(42)}║`);
  }
  console.log("╠════════════════════════════════════════════════════════════╣");
  console.log("║  Deletions by Type:                                        ║");
  for (const [mimeType, count] of stats.byMimeType) {
    const shortMime = mimeType.length > 30 ? mimeType.substring(0, 27) + "..." : mimeType;
    console.log(`║    ${shortMime.padEnd(35)}: ${String(count).padEnd(5)}║`);
  }
  console.log("╚════════════════════════════════════════════════════════════╝");
  console.log("");
}

async function main() {
  console.log("📊 Analytics Service starting...");
  console.log(`📡 Connecting to NATS at ${NATS_URL}`);
  console.log("");
  console.log("┌─────────────────────────────────────────────────────────┐");
  console.log("│  PATTERNS: Message Filter + Content-Based Router        │");
  console.log("│                                                         │");
  console.log("│  • Filter: Subscribes to 'files.>' (all file events)    │");
  console.log("│  • Router: Routes to handlers based on eventType        │");
  console.log("└─────────────────────────────────────────────────────────┘");
  console.log("");

  const nc = await createNatsConnection({ servers: [NATS_URL] });
  const { jsm, js } = await setupJetStream(nc);

  await ensureStream(jsm, STREAM_NAME, ["files.>"]);
  await ensureConsumer(jsm, STREAM_NAME, CONSUMER_NAME, FILTER_SUBJECT);

  console.log(`✅ Analytics ready. Listening on "${FILTER_SUBJECT}" (all file events)`);
  console.log("");

  // Print stats every 10 seconds
  setInterval(printStats, 10000);

  const consumer = await js.consumers.get(STREAM_NAME, CONSUMER_NAME);
  const messages = await consumer.consume();

  for await (const msg of messages) {
    try {
      const event = decode<unknown>(msg.data);

      // Content-Based Router: route to different handlers based on eventType
      if (isFileDeletedEvent(event)) {
        handleFileDeleted(event);
      } else if (isFilePlacedInTrashEvent(event)) {
        handleFileTrashed(event);
      } else {
        console.log(`📊 [Unknown] Received unknown event type`);
      }

      msg.ack();
    } catch (error) {
      console.error("❌ Error processing message:", error);
      msg.nak();
    }
  }
}

main().catch((error) => {
  console.error("💥 Fatal error:", error);
  process.exit(1);
});

