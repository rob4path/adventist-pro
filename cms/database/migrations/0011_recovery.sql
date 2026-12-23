CREATE TABLE account_recovery (
 email TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('email','link','backup')),
 hash TEXT NOT NULL UNIQUE,
 issued INTEGER NOT NULL,
 expires INTEGER NOT NULL,
 PRIMARY KEY(email,kind)
);
CREATE TRIGGER member_recovery_cleanup AFTER DELETE ON members
BEGIN DELETE FROM account_recovery WHERE email=OLD.email; END;
CREATE TRIGGER member_recovery_permission_change AFTER UPDATE OF role,scope,assigned ON members
BEGIN DELETE FROM account_recovery WHERE email=OLD.email AND (kind!='backup' OR (OLD.role <> NEW.role AND 'root' IN (OLD.role, NEW.role))); END;
CREATE TRIGGER owner_recovery_cleanup AFTER DELETE ON administrator
BEGIN DELETE FROM account_recovery WHERE email=OLD.email; END;
UPDATE roles SET rights=json_insert(rights,'$[#]','review')
WHERE id='admin' AND EXISTS (SELECT 1 FROM json_each(rights) WHERE value='create')
 AND EXISTS (SELECT 1 FROM json_each(rights) WHERE value='edit')
 AND EXISTS (SELECT 1 FROM json_each(rights) WHERE value='publish');
