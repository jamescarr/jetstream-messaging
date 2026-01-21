# File Trash Service

An event-driven file trash service demonstrating messaging patterns with **NATS JetStream**, **TypeScript**, and **AsyncAPI** documentation.

## Overview

This project demonstrates **Enterprise Integration Patterns** using NATS JetStream:

| Service | Pattern | Description |
|---------|---------|-------------|
| **Subscriber** | Competing Consumers | Processes `FileDeletedEvent`, stores in PostgreSQL |
| **Audit Logger** | Publish-Subscribe (Fan-out) | Receives same events as subscriber independently |
| **Analytics** | Message Filter + Content-Based Router | Subscribes to all events via wildcard, routes by type |
| **Publisher** | — | Generates `FileDeletedEvent` every second |

```
                                    ┌─────────────────┐
                                ┌──▶│   Subscriber    │──▶ PostgreSQL ──▶ FilePlacedInTrashEvent
                                │   │ (trash-processor)│
                                │   └─────────────────┘
┌───────────┐  FileDeletedEvent │
│ Publisher │──────────────────▶├──▶┌─────────────────┐
└───────────┘   files.deleted   │   │  Audit Logger   │──▶ Audit Log
                                │   │ (audit-logger)  │
                                │   └─────────────────┘
                                │
                                │   ┌─────────────────┐
                                └──▶│    Analytics    │──▶ Stats Dashboard
                                    │(analytics-service)│
    FilePlacedInTrashEvent ────────▶│  files.> wildcard │
        files.trashed               └─────────────────┘
```

## Tech Stack

- **Runtime**: Node.js 22+ with TypeScript
- **Package Manager**: pnpm
- **Messaging**: NATS with JetStream
- **Database**: PostgreSQL 16
- **Documentation**: AsyncAPI 3.0
- **Container**: Docker Compose
- **Task Runner**: Just

## Quick Start

### Prerequisites

- [Node.js 22+](https://nodejs.org/)
- [pnpm](https://pnpm.io/)
- [Docker](https://www.docker.com/)
- [Just](https://github.com/casey/just)

### Start Everything

```bash
# Start all services with Docker Compose
just up-build

# View logs
just logs
```

### Development Mode

```bash
# Install dependencies
just install

# Start infrastructure only
just infra

# Terminal 1: Subscriber (Competing Consumers pattern)
just dev-subscriber

# Terminal 2: Audit Logger (Publish-Subscribe / Fan-out pattern)
just dev-audit-logger

# Terminal 3: Analytics (Message Filter + Content-Based Router)
just dev-analytics

# Terminal 4: Publisher (generates events)
just dev-publisher
```

## Project Structure

```
file-trash-service/
├── docs/
│   └── asyncapi.yaml         # AsyncAPI documentation
├── migrations/
│   └── 001_create_trashed_files.sql
├── src/
│   ├── analytics/
│   │   └── index.ts          # Message Filter + Content-Based Router
│   ├── audit-logger/
│   │   └── index.ts          # Publish-Subscribe (Fan-out)
│   ├── db/
│   │   └── index.ts          # Database connection & queries
│   ├── events/
│   │   ├── FileDeletedEvent.ts
│   │   ├── FilePlacedInTrashEvent.ts
│   │   └── index.ts
│   ├── publisher/
│   │   └── index.ts          # Publishes FileDeletedEvent
│   ├── subscriber/
│   │   └── index.ts          # Competing Consumers pattern
│   └── shared/
│       └── nats.ts           # NATS/JetStream utilities
├── docker-compose.yml
├── Dockerfile
├── justfile
├── package.json
└── tsconfig.json
```

## Events

### FileDeletedEvent

Published to `files.deleted` when a file is deleted.

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "eventType": "FileDeletedEvent",
  "timestamp": "2026-01-20T10:30:00Z",
  "data": {
    "fileId": "660e8400-e29b-41d4-a716-446655440001",
    "fileName": "report.pdf",
    "filePath": "/users/user-001/documents/report.pdf",
    "fileSize": 1024000,
    "mimeType": "application/pdf",
    "userId": "user-001",
    "deletedAt": "2026-01-20T10:30:00Z"
  }
}
```

### FilePlacedInTrashEvent

Published to `files.trashed` after processing a deletion.

```json
{
  "eventId": "770e8400-e29b-41d4-a716-446655440002",
  "eventType": "FilePlacedInTrashEvent",
  "timestamp": "2026-01-20T10:30:01Z",
  "data": {
    "trashId": "880e8400-e29b-41d4-a716-446655440003",
    "fileId": "660e8400-e29b-41d4-a716-446655440001",
    "fileName": "report.pdf",
    "filePath": "/users/user-001/documents/report.pdf",
    "fileSize": 1024000,
    "mimeType": "application/pdf",
    "userId": "user-001",
    "trashedAt": "2026-01-20T10:30:00Z",
    "expiresAt": "2026-02-19T10:30:00Z",
    "originalEventId": "550e8400-e29b-41d4-a716-446655440000"
  }
}
```

## Just Commands

| Command | Description |
|---------|-------------|
| `just` | List all available commands |
| `just infra` | Start only NATS and PostgreSQL |
| `just dev-subscriber` | Run subscriber (Competing Consumers) |
| `just dev-audit-logger` | Run audit logger (Fan-out) |
| `just dev-analytics` | Run analytics (Message Filter + Router) |
| `just dev-publisher` | Run publisher (generates events) |
| `just up-build` | Build and start all services |
| `just down` | Stop all services |
| `just logs` | View all service logs |
| `just psql` | Connect to PostgreSQL CLI |
| `just show-trash` | Show recent trashed files |
| `just docs` | Start AsyncAPI Studio |
| `just nats-streams` | Show JetStream streams |

## AsyncAPI Documentation

The service is documented using AsyncAPI 3.0. View the documentation:

```bash
# Start AsyncAPI Studio
just docs

# Open http://localhost:8080 and load docs/asyncapi.yaml
```

Or generate static HTML:

```bash
just docs-generate
```

## Database Schema

The `trashed_files` table stores records of files moved to trash:

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key (trash record ID) |
| file_id | UUID | Original file identifier |
| file_name | VARCHAR | File name with extension |
| file_path | TEXT | Original file path |
| file_size | BIGINT | File size in bytes |
| mime_type | VARCHAR | MIME type |
| user_id | UUID | Owner's user ID |
| trashed_at | TIMESTAMP | When file was trashed |
| expires_at | TIMESTAMP | When file will be permanently deleted |
| original_event_id | UUID | Correlation ID to original event |
| created_at | TIMESTAMP | Record creation timestamp |

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NATS_URL` | `nats://localhost:4222` | NATS server URL |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_NAME` | `filetrash` | Database name |
| `DB_USER` | `postgres` | Database user |
| `DB_PASSWORD` | `postgres` | Database password |

## License

MIT

