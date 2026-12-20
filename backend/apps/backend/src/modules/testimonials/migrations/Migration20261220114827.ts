import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261220114827 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "product_insight" ("id" text not null, "product_id" text not null, "content" text not null, "source_field" text not null, "source_text" text not null, "batch_id" text not null, "status" text check ("status" in ('draft', 'approved', 'rejected')) not null default 'draft', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "product_insight_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_insight_deleted_at" ON "product_insight" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_insight_product_id_status" ON "product_insight" ("product_id", "status") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "product_insight" cascade;`);
  }

}
