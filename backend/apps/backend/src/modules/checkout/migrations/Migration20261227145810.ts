import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261227145810 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "order_email" drop constraint if exists "order_email_key_unique";`);
    this.addSql(`alter table if exists "checkout_session" drop constraint if exists "checkout_session_cart_id_unique";`);
    this.addSql(`create table if not exists "checkout_session" ("id" text not null, "cart_id" text not null, "quote_id" text null, "fingerprint" text null, "expires_at" timestamptz null, "receipt_token" text not null, "order_id" text null, "state" text check ("state" in ('ready', 'completing', 'completed')) not null default 'ready', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "checkout_session_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_checkout_session_cart_id_unique" ON "checkout_session" ("cart_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_checkout_session_deleted_at" ON "checkout_session" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "order_email" ("id" text not null, "key" text not null, "order_id" text not null, "audience" text check ("audience" in ('business', 'customer')) not null, "state" text check ("state" in ('pending', 'sending', 'sent', 'failed', 'uncertain')) not null default 'pending', "attempts" integer not null default 0, "max_attempts" integer not null default 3, "next_attempt_at" timestamptz null, "last_error" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "order_email_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_order_email_key_unique" ON "order_email" ("key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_order_email_deleted_at" ON "order_email" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "checkout_session" cascade;`);

    this.addSql(`drop table if exists "order_email" cascade;`);
  }

}
