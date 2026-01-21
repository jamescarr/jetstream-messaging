# File Trash Service - Task Runner
# https://github.com/casey/just

set dotenv-load := true

# Default recipe - show available commands
default:
    @just --list

# =============================================================================
# Development
# =============================================================================

# Install dependencies
install:
    pnpm install

# Build TypeScript
build:
    pnpm build

# Run TypeScript compiler in watch mode
watch:
    pnpm typecheck --watch

# Run the publisher in development mode
dev-publisher:
    pnpm dev:publisher

# Run the subscriber in development mode (Competing Consumers pattern)
dev-subscriber:
    pnpm dev:subscriber

# Run the audit logger (Publish-Subscribe / Fan-out pattern)
dev-audit-logger:
    pnpm dev:audit-logger

# Run the analytics service (Content-Based Router + Message Filter patterns)
dev-analytics:
    pnpm dev:analytics

# Run all services in development (requires multiple terminals)
dev:
    @echo "Start these in separate terminals:"
    @echo ""
    @echo "  just dev-subscriber     # Competing Consumers - processes deletions"
    @echo "  just dev-audit-logger   # Publish-Subscribe - fan-out to audit log"
    @echo "  just dev-analytics      # Content-Based Router - aggregates all events"
    @echo "  just dev-publisher      # Publishes FileDeletedEvent every second"
    @echo ""
    @echo "The subscriber and audit-logger both receive FileDeletedEvent (fan-out)."
    @echo "The analytics service receives ALL file events via wildcard (files.>)."

# =============================================================================
# Docker Compose
# =============================================================================

# Start all infrastructure (NATS + PostgreSQL)
infra:
    docker compose up -d nats postgres

# Start all services including publisher and subscriber
up:
    docker compose up -d

# Start with build
up-build:
    docker compose up -d --build

# Stop all services
down:
    docker compose down

# Stop and remove volumes
down-clean:
    docker compose down -v

# View logs for all services
logs:
    docker compose logs -f

# View publisher logs
logs-publisher:
    docker compose logs -f publisher

# View subscriber logs
logs-subscriber:
    docker compose logs -f subscriber

# View NATS logs
logs-nats:
    docker compose logs -f nats

# View PostgreSQL logs
logs-postgres:
    docker compose logs -f postgres

# Restart a specific service
restart service:
    docker compose restart {{ service }}

# =============================================================================
# Database
# =============================================================================

# Connect to PostgreSQL CLI
psql:
    docker compose exec postgres psql -U postgres -d filetrash

# Run migrations manually
migrate:
    docker compose exec postgres psql -U postgres -d filetrash -f /docker-entrypoint-initdb.d/001_create_trashed_files.sql

# Show trashed files in database
show-trash:
    docker compose exec postgres psql -U postgres -d filetrash -c "SELECT id, file_name, user_id, trashed_at, expires_at FROM trashed_files ORDER BY trashed_at DESC LIMIT 20;"

# Count trashed files
count-trash:
    docker compose exec postgres psql -U postgres -d filetrash -c "SELECT COUNT(*) as total, user_id FROM trashed_files GROUP BY user_id;"

# =============================================================================
# NATS / JetStream
# =============================================================================

# Show NATS server info
nats-info:
    curl -s http://localhost:8222/varz | jq '.server_name, .jetstream'

# Show JetStream streams
nats-streams:
    curl -s http://localhost:8222/jsz | jq '.streams'

# Show connections
nats-connections:
    curl -s http://localhost:8222/connz | jq '.connections'

# =============================================================================
# AsyncAPI Documentation
# =============================================================================

# Start AsyncAPI Studio (accessible at http://localhost:8080)
docs:
    docker compose --profile docs up -d asyncapi-studio
    @echo "AsyncAPI Studio available at http://localhost:8080"
    @echo "Open docs/asyncapi.yaml in the studio"

# Stop AsyncAPI Studio
docs-stop:
    docker compose --profile docs down

# Validate AsyncAPI document
docs-validate:
    npx @asyncapi/cli validate docs/asyncapi.yaml

# Generate HTML documentation
docs-generate:
    npx @asyncapi/cli generate fromTemplate docs/asyncapi.yaml @asyncapi/html-template -o docs/html

# =============================================================================
# Testing & Quality
# =============================================================================

# Type check
typecheck:
    pnpm typecheck

# Lint code
lint:
    pnpm lint

# =============================================================================
# Cleanup
# =============================================================================

# Clean build artifacts
clean:
    rm -rf dist node_modules

# Full reset - removes containers, volumes, and build artifacts
reset: down-clean clean
    @echo "Full reset complete"

