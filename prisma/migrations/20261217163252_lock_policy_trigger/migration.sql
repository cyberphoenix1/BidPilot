CREATE OR REPLACE FUNCTION prevent_policy_change() RETURNS trigger AS $$
BEGIN
  IF OLD."lockedPolicy" IS NOT NULL AND (
       NEW."lockedPolicy" IS DISTINCT FROM OLD."lockedPolicy"
    OR NEW."policyHash" IS DISTINCT FROM OLD."policyHash"
    OR NEW."policyLockedAt" IS DISTINCT FROM OLD."policyLockedAt"
  ) THEN
    RAISE EXCEPTION 'The agreed policy is locked and cannot be changed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER contract_policy_lock
BEFORE UPDATE ON "Contract"
FOR EACH ROW EXECUTE FUNCTION prevent_policy_change();