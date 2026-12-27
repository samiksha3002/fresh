import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261227154730 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "checkout_session" drop constraint if exists "checkout_session_receipt_token_unique";`);
    this.addSql(`alter table if exists "checkout_session" add column if not exists "emails_queued" boolean not null default false;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_checkout_session_receipt_token_unique" ON "checkout_session" ("receipt_token") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop index if exists "IDX_checkout_session_receipt_token_unique";`);
    this.addSql(`alter table if exists "checkout_session" drop column if exists "emails_queued";`);
  }

}
