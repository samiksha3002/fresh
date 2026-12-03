import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261202021125 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "blog_draft_request" drop constraint if exists "blog_draft_request_key_hash_unique";`);
    this.addSql(`create table if not exists "blog_draft_request" ("id" text not null, "key_hash" text not null, "request_hash" text not null, "blog_post_id" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "blog_draft_request_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_blog_draft_request_deleted_at" ON "blog_draft_request" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_blog_draft_request_key_hash_unique" ON "blog_draft_request" ("key_hash");`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "blog_draft_request" cascade;`);
  }

}
