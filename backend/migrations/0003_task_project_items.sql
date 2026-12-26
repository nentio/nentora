ALTER TABLE personal_tasks ADD COLUMN item_id INTEGER REFERENCES project_items (id) ON DELETE SET NULL
    CHECK (item_id IS NULL OR parent_id IS NULL);

CREATE INDEX personal_tasks_item ON personal_tasks (item_id);

CREATE TRIGGER personal_tasks_item_owner_on_insert BEFORE INSERT ON personal_tasks
WHEN NEW.item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM project_items JOIN projects ON projects.id = project_items.project_id
    WHERE project_items.id = NEW.item_id AND projects.owner_id = NEW.owner_id
)
BEGIN
    SELECT RAISE(ABORT, 'a task and its project item must have the same owner');
END;

CREATE TRIGGER personal_tasks_item_owner_on_update BEFORE UPDATE OF item_id, owner_id ON personal_tasks
WHEN NEW.item_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM project_items JOIN projects ON projects.id = project_items.project_id
    WHERE project_items.id = NEW.item_id AND projects.owner_id = NEW.owner_id
)
BEGIN
    SELECT RAISE(ABORT, 'a task and its project item must have the same owner');
END;
