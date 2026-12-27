import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { internal } from "./_generated/api";

// Version history — one snapshot per save (see files.saveAll). Browse and
// revert to any of the last 30 states.

const versionMeta = v.object({
  _id: v.id("versions"),
  _creationTime: v.number(),
  version: v.number(),
  createdAt: v.number(),
  fileCount: v.number(),
});

export const list = query({
  args: { projectId: v.id("projects") },
  returns: v.array(versionMeta),
  handler: async (ctx, { projectId }) => {
    const rows = await ctx.db
      .query("versions")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .order("desc")
      .take(30);
    return rows.map((r) => ({
      _id: r._id,
      _creationTime: r._creationTime,
      version: r.version,
      createdAt: r.createdAt,
      fileCount: r.files.length,
    }));
  },
});

export const get = query({
  args: { versionId: v.id("versions") },
  returns: v.union(v.array(v.object({ path: v.string(), content: v.string() })), v.null()),
  handler: async (ctx, { versionId }) => {
    const row = await ctx.db.get(versionId);
    return row ? row.files : null;
  },
});

export const revert = mutation({
  args: { versionId: v.id("versions") },
  returns: v.null(),
  handler: async (ctx, { versionId }) => {
    const row = await ctx.db.get(versionId);
    if (!row) throw new Error("That version no longer exists");
    // Re-saving writes the snapshot back as a new (also revertible) version.
    await ctx.runMutation(internal.files.saveAll, {
      projectId: row.projectId,
      files: row.files,
    });
    const project = await ctx.db.get(row.projectId);
    if (project) await ctx.db.patch(row.projectId, { updatedAt: Date.now() });
    return null;
  },
});
