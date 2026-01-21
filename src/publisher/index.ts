import { v4 as uuidv4 } from "uuid";
import {
  createNatsConnection,
  setupJetStream,
  ensureStream,
  encode,
} from "../shared/nats.js";
import { FileDeletedEvent } from "../events/index.js";

const NATS_URL = process.env.NATS_URL || "nats://localhost:4222";
const STREAM_NAME = "FILE_EVENTS";
const SUBJECT = "files.deleted";

// Sample user UUIDs for generating random events
const USERS = [
  "a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d",
  "b2c3d4e5-f6a7-4b5c-9d0e-1f2a3b4c5d6e",
  "c3d4e5f6-a7b8-4c5d-0e1f-2a3b4c5d6e7f",
  "d4e5f6a7-b8c9-4d5e-1f2a-3b4c5d6e7f8a",
  "e5f6a7b8-c9d0-4e5f-2a3b-4c5d6e7f8a9b",
];

const FILE_NAMES = [
  "report.pdf",
  "vacation-photo.jpg",
  "budget-2024.xlsx",
  "presentation.pptx",
  "meeting-notes.docx",
  "screenshot.png",
  "backup.zip",
  "config.json",
  "readme.md",
  "invoice.pdf",
];

const MIME_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".zip": "application/zip",
  ".json": "application/json",
  ".md": "text/markdown",
};

function getRandomElement<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function getFileExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  return lastDot !== -1 ? fileName.substring(lastDot) : "";
}

function generateRandomFileDeletedEvent(): FileDeletedEvent {
  const fileName = getRandomElement(FILE_NAMES);
  const userId = getRandomElement(USERS);
  const extension = getFileExtension(fileName);
  const now = new Date().toISOString();

  return {
    eventId: uuidv4(),
    eventType: "FileDeletedEvent",
    timestamp: now,
    data: {
      fileId: uuidv4(),
      fileName,
      filePath: `/users/${userId.substring(0, 8)}/documents/${fileName}`,
      fileSize: Math.floor(Math.random() * 10_000_000) + 1000, // 1KB to 10MB
      mimeType: MIME_TYPES[extension] || "application/octet-stream",
      userId,
      deletedAt: now,
    },
  };
}

async function main() {
  console.log("🚀 File Deleted Event Publisher starting...");
  console.log(`📡 Connecting to NATS at ${NATS_URL}`);

  const nc = await createNatsConnection({ servers: [NATS_URL] });
  const { jsm, js } = await setupJetStream(nc);

  // Ensure stream exists
  await ensureStream(jsm, STREAM_NAME, ["files.>"]);

  console.log(`✅ Publisher ready. Sending FileDeletedEvent every second to "${SUBJECT}"`);

  // Send event every second
  const interval = setInterval(async () => {
    try {
      const event = generateRandomFileDeletedEvent();
      const ack = await js.publish(SUBJECT, encode(event));
      console.log(
        `📤 Published FileDeletedEvent: ${event.eventId.substring(0, 8)}... ` +
        `(file: ${event.data.fileName}, user: ${event.data.userId.substring(0, 8)}...) ` +
        `[seq: ${ack.seq}]`
      );
    } catch (error) {
      console.error("❌ Failed to publish event:", error);
    }
  }, 1000);

  // Graceful shutdown
  const shutdown = async () => {
    console.log("\n🛑 Shutting down publisher...");
    clearInterval(interval);
    await nc.drain();
    console.log("👋 Publisher shutdown complete");
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error("💥 Fatal error:", error);
  process.exit(1);
});

