import { MikroORM } from "@medusajs/framework/mikro-orm/postgresql"
import { Migrator } from "@medusajs/framework/mikro-orm/migrations"
import { toMikroOrmEntities } from "@medusajs/framework/utils"
import BlogPost from "../models/blog-post"
import BlogDraftRequest from "../models/blog-draft-request"
import { Migration20261202012749 } from "../migrations/Migration20261202012749"
import { Migration20261202021125 } from "../migrations/Migration20261202021125"

describe("blog database schema (offline)", () => {
  it("matches the migration snapshot and includes indexes, defaults and timestamps", async () => {
    const orm = await MikroORM.init({
      entities: toMikroOrmEntities([BlogPost, BlogDraftRequest]),
      dbName: "blog",
      clientUrl: "postgresql://unused:unused@127.0.0.1:1/blog",
      connect: false,
      ensureDatabase: false,
      discovery: { disableDynamicFileAccess: true },
      metadataCache: { enabled: false },
      extensions: [Migrator],
      migrations: { path: "./src/modules/blog/migrations", snapshotName: ".snapshot-blog" },
    })
    const execute = jest.spyOn(orm.em.getConnection(), "execute").mockRejectedValue(new Error("Database access forbidden in offline tests"))
    try {
      const sql = await orm.schema.getCreateSchemaSQL({ wrap: false })
      for (const column of ["title", "slug", "content", "author", "category", "tags", "seo_title", "meta_description", "created_at", "updated_at", "published_at", "deleted_at"]) {
        expect(sql).toContain(`"${column}"`)
      }
      expect(sql).toContain("CREATE UNIQUE INDEX")
      expect(sql).toContain('"IDX_blog_post_slug_unique"')
      expect(sql).toContain("WHERE deleted_at IS NULL")
      expect(sql).toContain("'draft', 'published', 'archived'")
      const snapshot = (orm.getMigrator() as any).getSchemaFromSnapshot()
      expect(snapshot).toBeDefined()
      expect(await orm.schema.getUpdateSchemaMigrationSQL({ fromSchema: snapshot, wrap: false })).toEqual({ up: "", down: "" })

      const migration = new Migration20261202012749(orm.em.getDriver(), orm.config)
      await migration.up()
      const receipts = new Migration20261202021125(orm.em.getDriver(), orm.config)
      await receipts.up()
      const statements = [...migration.getQueries(), ...receipts.getQueries()].join("\n")
      for (const statement of sql.split(";\n").map((part) => part.trim()).filter(Boolean)) {
        expect(statements).toContain(statement.replace(/create table "(blog_post|blog_draft_request)"/g, 'create table if not exists "$1"'))
      }
      const unique = receipts.getQueries().find((statement) => String(statement).includes("CREATE UNIQUE INDEX"))
      expect(unique).toContain('"key_hash"')
      expect(unique).not.toContain("WHERE")
      receipts.reset()
      await receipts.down()
      expect(receipts.getQueries()).toEqual(['drop table if exists "blog_draft_request" cascade;'])
      migration.reset()
      await migration.down()
      expect(migration.getQueries()).toEqual(['drop table if exists "blog_post" cascade;'])
      expect(execute).not.toHaveBeenCalled()
    } finally {
      await orm.close(true)
    }
  }, 30000)
})
