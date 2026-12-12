CREATE TABLE encrypted_attachment_store (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    id TEXT NOT NULL,
    key BLOB NOT NULL CHECK (typeof(key) = 'blob' AND length(key) = 32),
    active INTEGER NOT NULL CHECK (active IN (0, 1))
);

CREATE TABLE encrypted_attachment_migration (
    sha256 TEXT PRIMARY KEY NOT NULL,
    published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1))
);

-- Older desktop versions always seed project_templates while opening a workspace,
-- but do not reject higher user_version values. This keeps them from loading the
-- workspace, including when every seed row already exists.
CREATE TRIGGER encrypted_workspace_template_guard BEFORE INSERT ON project_templates
BEGIN
    SELECT nine_hundred_project_encrypted_attachment_store_v1();
END;

-- An older instance already open during migration must also stop inserting or
-- replacing attachment records before it can create files in the legacy store.
CREATE TRIGGER encrypted_workspace_attachment_insert_guard BEFORE INSERT ON attachments
BEGIN
    SELECT nine_hundred_project_encrypted_attachment_store_v1();
END;
CREATE TRIGGER encrypted_workspace_attachment_update_guard BEFORE UPDATE ON attachments
BEGIN
    SELECT nine_hundred_project_encrypted_attachment_store_v1();
END;
