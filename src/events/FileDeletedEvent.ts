export interface FileDeletedEvent {
  eventId: string;
  eventType: "FileDeletedEvent";
  timestamp: string;
  data: {
    fileId: string;
    fileName: string;
    filePath: string;
    fileSize: number;
    mimeType: string;
    userId: string;
    deletedAt: string;
  };
}

export function isFileDeletedEvent(obj: unknown): obj is FileDeletedEvent {
  if (typeof obj !== "object" || obj === null) return false;
  const event = obj as Record<string, unknown>;
  return (
    event.eventType === "FileDeletedEvent" &&
    typeof event.eventId === "string" &&
    typeof event.timestamp === "string" &&
    typeof event.data === "object"
  );
}

