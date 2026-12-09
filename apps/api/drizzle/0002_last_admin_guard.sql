-- O sistema nunca pode ficar sem admin: bloqueia DELETE ou rebaixamento do último admin.
-- O lock consultivo serializa remoções concorrentes de admins (duas transações não removem
-- "o penúltimo" ao mesmo tempo). A API mapeia a mensagem LAST_ADMIN para 409.
CREATE OR REPLACE FUNCTION prevent_last_admin_removal() RETURNS trigger AS $$
BEGIN
  IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role <> 'admin') THEN
    PERFORM pg_advisory_xact_lock(hashtext('reseerve.last_admin'));
    IF NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND id <> OLD.id) THEN
      RAISE EXCEPTION 'LAST_ADMIN';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER users_prevent_last_admin_removal
  BEFORE DELETE OR UPDATE OF role ON users
  FOR EACH ROW EXECUTE FUNCTION prevent_last_admin_removal();
