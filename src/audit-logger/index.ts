/**
 * Audit Logger Service
 * 
 * PATTERN: Publish-Subscribe (Fan-out)
 * 
 * This service demonstrates the fan-out pattern where multiple consumers
 * independently receive the same messages. Both the trash-processor AND
 * this audit-logger receive every FileDeletedEvent.
 * 
 * Each consumer has its own durable name and maintains its own position
 * in the stream, so they process messages independently.
 */

import {
  createNatsConnection,
  setupJetStream,
  ensureStream,
  ensureConsumer,
  decode,
} from "../shared/nats.js";
import { FileDeletedEvent, isFileDeletedEvent } from "../events/index.js";

const NATS_URL = process.env.NATS_URL || "nats://localhost:4222";
const STREAM_NAME = "FILE_EVENTS";
const INPUT_SUBJECT = "files.deleted";
const CONSUMER_NAME = "audit-logger"; // Different from trash-processor!

async function main() {
  console.log("📋 Audit Logger starting...");
  console.log(`📡 Connecting to NATS at ${NATS_URL}`);
  console.log("");
  console.log("┌─────────────────────────────────────────────────────────┐");
  console.log("│  PATTERN: Publish-Subscribe (Fan-out)                   │");
  console.log("│                                                         │");
  console.log("│  This consumer receives the SAME messages as the        │");
  console.log("│  trash-processor. Each has its own durable consumer     │");
  console.log("│  and processes messages independently.                  │");
  console.log("└─────────────────────────────────────────────────────────┘");
  console.log("");

  const nc = await createNatsConnection({ servers: [NATS_URL] });
  const { jsm, js } = await setupJetStream(nc);

  // Ensure stream and our own consumer exist
  await ensureStream(jsm, STREAM_NAME, ["files.>"]);
  await ensureConsumer(jsm, STREAM_NAME, CONSUMER_NAME, INPUT_SUBJECT);

  console.log(`✅ Audit Logger ready. Listening on "${INPUT_SUBJECT}"`);
  console.log("");

  const consumer = await js.consumers.get(STREAM_NAME, CONSUMER_NAME);
  const messages = await consumer.consume();

  for await (const msg of messages) {
    try {
      const event = decode<unknown>(msg.data);

      if (!isFileDeletedEvent(event)) {
        msg.ack();
        continue;
      }

      // Simulate audit logging - in reality this might write to an audit table,
      // send to a SIEM, or write to a compliance log
      const auditEntry = {
        timestamp: new Date().toISOString(),
        action: "FILE_DELETED",
        userId: event.data.userId,
        fileId: event.data.fileId,
        fileName: event.data.fileName,
        filePath: event.data.filePath,
        fileSize: event.data.fileSize,
        eventId: event.eventId,
      };

      console.log(`📋 AUDIT LOG: ${JSON.stringify(auditEntry)}`);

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

