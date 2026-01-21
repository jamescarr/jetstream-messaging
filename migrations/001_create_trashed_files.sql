-- Create trashed_files table
CREATE TABLE IF NOT EXISTS trashed_files (
    id UUID PRIMARY KEY,
    file_id UUID NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    user_id UUID NOT NULL,
    trashed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    original_event_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT unique_file_trash UNIQUE (file_id, user_id)
);

-- Index for querying by user
CREATE INDEX IF NOT EXISTS idx_trashed_files_user_id ON trashed_files(user_id);

-- Index for finding expired files
CREATE INDEX IF NOT EXISTS idx_trashed_files_expires_at ON trashed_files(expires_at);

-- Index for original event correlation
CREATE INDEX IF NOT EXISTS idx_trashed_files_original_event_id ON trashed_files(original_event_id);

