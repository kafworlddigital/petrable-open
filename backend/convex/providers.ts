import { v } from "convex/values";
import { query, mutation, internalQuery } from "./_generated/server";
import { PROVIDER_KEY_ORIGINS_ENV, validateCustomProviderEndpoint } from "./integrationSafety";

// User-added model providers. Anything OpenAI-compatible works: give it a
// name, the chat-completions URL, the model id, and the NAME of the Convex
// env var that holds the API key (set with `npx convex env set KEY value`).
// The key itself is never stored here or sent to the app.

const providerShape = v.object({
  _id: v.id("providers"),
  _creationTime: v.number(),
  name: v.string(),
  url: v.string(),
  model: v.string(),
  keyEnv: v.string(),
  tier: v.string(),
});

export const list = query({
  args: {},
  returns: v.array(providerShape),
  handler: async (ctx) => {
    return await ctx.db.query("providers").order("asc").take(50);
  },
});

export const add = mutation({
  args: {
    name: v.string(),
    url: v.string(),
    model: v.string(),
    keyEnv: v.string(),
    tier: v.optional(v.string()),
  },
  returns: v.id("providers"),
  handler: async (ctx, { name, url, model, keyEnv, tier }) => {
    const cleanName = name.trim().slice(0, 40);
    if (!cleanName) throw new Error("Give the model a name");
    const endpoint = validateCustomProviderEndpoint(url, keyEnv, process.env[PROVIDER_KEY_ORIGINS_ENV]);
    const cleanModel = model.trim();
    if (!cleanModel) throw new Error("The model id is required");
    const cleanTier = tier === "fast" || tier === "smart" ? tier : "balanced";

    // Re-adding the same name replaces it (one row per model).
    for (const p of await ctx.db.query("providers").collect()) {
      if (p.name === cleanName) await ctx.db.delete(p._id);
    }
    const count = await ctx.db.query("providers").collect();
    if (count.length >= 20) throw new Error("Provider limit reached (20)");

    return await ctx.db.insert("providers", {
      name: cleanName,
      url: endpoint.url,
      model: cleanModel,
      keyEnv: endpoint.keyEnv,
      tier: cleanTier,
    });
  },
});

export const remove = mutation({
  args: { id: v.id("providers") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const provider = await ctx.db.get(id);
    if (provider) await ctx.db.delete(id);
    return null;
  },
});

export const listInternal = internalQuery({
  args: {},
  returns: v.array(providerShape),
  handler: async (ctx) => {
    return await ctx.db.query("providers").collect();
  },
});
