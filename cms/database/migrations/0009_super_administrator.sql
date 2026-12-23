-- Reserved role for invited administrators. Effective rights are enforced by the Worker.
-- Fail on any existing role with the same ID or name instead of elevating its members.
INSERT INTO roles (id, name, rights) VALUES ('root', 'Super administrator', '[]');
