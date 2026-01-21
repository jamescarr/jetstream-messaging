import pg from "pg";

const { Pool } = pg;

export interface DbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

let pool: pg.Pool | null = null;

export async function createDbPool(config: DbConfig): Promise<pg.Pool> {
  pool = new Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  // Test connection
  const client = await pool.connect();
  console.log(`Connected to PostgreSQL at ${config.host}:${config.port}/${config.database}`);
  client.release();

  return pool;
}

export function getPool(): pg.Pool {
  if (!pool) {
    throw new Error("Database pool not initialized. Call createDbPool first.");
  }
  return pool;
}

export async function closeDbPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    console.log("Database pool closed");
  }
}

export interface TrashedFile {
  id: string;
  file_id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  mime_type: string;
  user_id: string;
  trashed_at: Date;
  expires_at: Date;
  original_event_id: string;
  created_at: Date;
}

export async function insertTrashedFile(
  pool: pg.Pool,
  trashedFile: Omit<TrashedFile, "created_at">
): Promise<TrashedFile> {
  const result = await pool.query<TrashedFile>(
    `INSERT INTO trashed_files (
      id, file_id, file_name, file_path, file_size, mime_type, 
      user_id, trashed_at, expires_at, original_event_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *`,
    [
      trashedFile.id,
      trashedFile.file_id,
      trashedFile.file_name,
      trashedFile.file_path,
      trashedFile.file_size,
      trashedFile.mime_type,
      trashedFile.user_id,
      trashedFile.trashed_at,
      trashedFile.expires_at,
      trashedFile.original_event_id,
    ]
  );
  return result.rows[0];
}

export async function getTrashedFilesByUser(
  pool: pg.Pool,
  userId: string
): Promise<TrashedFile[]> {
  const result = await pool.query<TrashedFile>(
    "SELECT * FROM trashed_files WHERE user_id = $1 ORDER BY trashed_at DESC",
    [userId]
  );
  return result.rows;
}

