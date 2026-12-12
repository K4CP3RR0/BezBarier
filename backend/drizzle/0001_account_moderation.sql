CREATE TABLE "account_bans" (
	"user_id" varchar(36) PRIMARY KEY NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_bans" ADD CONSTRAINT "account_bans_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO roles (code, name, description)
VALUES ('ADMIN', 'Administrator', 'Zarządza kontami i moderuje bariery')
ON CONFLICT (code) DO NOTHING;
--> statement-breakpoint
CREATE FUNCTION prevent_banned_sessions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM id FROM "user" WHERE id = NEW."userId" FOR SHARE;
  IF EXISTS (SELECT 1 FROM account_bans WHERE user_id = NEW."userId") THEN
    RAISE EXCEPTION 'This account is blocked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER session_reject_banned_accounts
BEFORE INSERT ON "session" FOR EACH ROW EXECUTE FUNCTION prevent_banned_sessions();
