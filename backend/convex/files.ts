import { v } from "convex/values";
import { query, internalMutation, internalQuery } from "./_generated/server";

const fileShape = v.object({
  _id: v.id("files"),
  _creationTime: v.number(),
  projectId: v.id("projects"),
  path: v.string(),
  content: v.string(),
});

export const list = query({
  args: { projectId: v.id("projects") },
  returns: v.array(fileShape),
  handler: async (ctx, { projectId }) => {
    const files = await ctx.db
      .query("files")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .collect();
    return files.sort((a, b) => a.path.localeCompare(b.path));
  },
});

export const getAll = internalQuery({
  args: { projectId: v.id("projects") },
  returns: v.array(fileShape),
  handler: async (ctx, { projectId }) => {
    return await ctx.db
      .query("files")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .collect();
  },
});

export const saveAll = internalMutation({
  args: {
    projectId: v.id("projects"),
    files: v.array(v.object({ path: v.string(), content: v.string() })),
    webPreview: v.optional(v.object({
      name: v.string(),
      emoji: v.string(),
      sandboxId: v.string(),
      previewUrl: v.string(),
      version: v.number(),
    })),
  },
  returns: v.null(),
  handler: async (ctx, { projectId, files, webPreview }) => {
    // Publish the verified preview, project metadata and file snapshot together.
    if (webPreview) {
      const project = await ctx.db.get(projectId);
      if (!project || project.platform === "mobile" || project.version + 1 !== webPreview.version) {
        throw new Error("The project changed while preparing the preview");
      }
      await ctx.db.patch(projectId, {
        ...webPreview, status: "live", statusDetail: "Live", error: undefined, updatedAt: Date.now(),
      });
    }
    const existing = await ctx.db
      .query("files")
      .withIndex("by_project", (q) => q.eq("projectId", projectId))
      .collect();
    for (const f of existing) await ctx.db.delete(f._id);
    for (const f of files) {
      await ctx.db.insert("files", { projectId, path: f.path, content: f.content });
    }
    // Snapshot every saved state so any build can be reverted to.
    if (files.length) {
      const latest = await ctx.db
        .query("versions")
        .withIndex("by_project", (q) => q.eq("projectId", projectId))
        .order("desc")
        .first();
      await ctx.db.insert("versions", {
        projectId,
        version: (latest?.version ?? 0) + 1,
        files,
        createdAt: Date.now(),
      });
      // Keep the most recent 30 snapshots.
      const all = await ctx.db
        .query("versions")
        .withIndex("by_project", (q) => q.eq("projectId", projectId))
        .order("desc")
        .collect();
      for (const old of all.slice(30)) await ctx.db.delete(old._id);
    }
    return null;
  },
});
