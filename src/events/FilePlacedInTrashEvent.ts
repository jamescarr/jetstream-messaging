export interface FilePlacedInTrashEvent {
  eventId: string;
  eventType: "FilePlacedInTrashEvent";
  timestamp: string;
  data: {
    trashId: string;
    fileId: string;
    fileName: string;
    filePath: string;
    fileSize: number;
    mimeType: string;
    userId: string;
    trashedAt: string;
    expiresAt: string;
    originalEventId: string;
  };
}

