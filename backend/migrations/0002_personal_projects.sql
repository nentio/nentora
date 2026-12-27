ALTER TABLE projects ADD COLUMN owner_id INTEGER REFERENCES users (id) ON DELETE CASCADE;

CREATE INDEX projects_owner ON projects (owner_id);

CREATE TRIGGER projects_keep_owner BEFORE UPDATE OF owner_id ON projects
WHEN NEW.owner_id IS NOT OLD.owner_id
BEGIN
    SELECT RAISE(ABORT, 'a project cannot change its owner');
END;

CREATE TRIGGER milestones_keep_project BEFORE UPDATE OF project_id ON milestones
WHEN NEW.project_id <> OLD.project_id
BEGIN
    SELECT RAISE(ABORT, 'a milestone cannot change its project');
END;

CREATE TRIGGER project_items_keep_project BEFORE UPDATE OF project_id ON project_items
WHEN NEW.project_id <> OLD.project_id
BEGIN
    SELECT RAISE(ABORT, 'an item cannot change its project');
END;
