import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  projects: defineTable({
    name: v.string(),
    emoji: v.string(),
    prompt: v.string(),
    // web: queued | generating | sandbox | uploading | starting | live | updating | waking | error
    // mobile adds: building | signing | mac_queued | mac_building
    status: v.string(),
    statusDetail: v.optional(v.string()),
    // "web" (Daytona sandbox) or "mobile" (Chorus iOS build); absent = web
    platform: v.optional(v.string()),
    // Free model tier key used for generation (see convex/models.ts)
    model: v.optional(v.string()),
    // Built-in skill applied to this project's builds (see convex/skills.ts)
    skill: v.optional(v.string()),
    // Agent mode: after generating, run a self-review/refine pass.
    agent: v.optional(v.boolean()),
    sandboxId: v.optional(v.string()),
    previewUrl: v.optional(v.string()),
    // Mobile build pipeline state (Chorus or local Mac worker)
    buildJobId: v.optional(v.string()),
    appUrl: v.optional(v.string()),
    simBuildId: v.optional(v.string()),
    signBuildId: v.optional(v.string()),
    installUrl: v.optional(v.string()),
    version: v.number(),
    error: v.optional(v.string()),
    updatedAt: v.number(),
  }),

  messages: defineTable({
    projectId: v.id("projects"),
    // user | agent | log
    role: v.string(),
    content: v.string(),
  }).index("by_project", ["projectId"]),

  files: defineTable({
    projectId: v.id("projects"),
    path: v.string(),
    content: v.string(),
  }).index("by_project", ["projectId"]),

  // User-added model providers (OpenAI-compatible). The API key never lives
  // here — `keyEnv` names the Convex env var that holds it.
  providers: defineTable({
    name: v.string(),
    url: v.string(),
    model: v.string(),
    keyEnv: v.string(),
    // fast | balanced | smart — the free-chain tier to fall back to
    tier: v.string(),
  }),

  // House brand — learned once from a URL, applied to every build (single row).
  brand: defineTable({
    tokens: v.string(),
    source: v.optional(v.string()),
    updatedAt: v.number(),
  }),

  // File snapshots — version history / revert. One row per save.
  versions: defineTable({
    projectId: v.id("projects"),
    version: v.number(),
    files: v.array(v.object({ path: v.string(), content: v.string() })),
    createdAt: v.number(),
  }).index("by_project", ["projectId"]),
});
