import { v } from "convex/values";
import { query, mutation, internalQuery, internalMutation, action } from "./_generated/server";
import { internal } from "./_generated/api";
import { extractBrandTokens } from "./tokens";
import { fetchPageHtml } from "./render";

// House brand — learned once from a URL, applied to every build. A single
// row. Tokens are plain text (colours / fonts / radii) so they can be fed
// straight into the builder's system prompt.

const brandShape = v.object({
  tokens: v.string(),
  source: v.optional(v.string()),
  updatedAt: v.number(),
});

async function readBrand(ctx: { db: any }) {
  return await ctx.db.query("brand").first();
}

async function brandDTO(ctx: { db: any }) {
  const brand = await readBrand(ctx);
  return brand ? { tokens: brand.tokens, source: brand.source, updatedAt: brand.updatedAt } : null;
}

export const get = query({
  args: {},
  returns: v.union(brandShape, v.null()),
  handler: async (ctx) => await brandDTO(ctx),
});

export const getInternal = internalQuery({
  args: {},
  returns: v.union(brandShape, v.null()),
  handler: async (ctx) => await brandDTO(ctx),
});

export const setInternal = internalMutation({
  args: { tokens: v.string(), source: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { tokens, source }) => {
    const clean = tokens.trim();
    const existing = await readBrand(ctx);
    if (existing) {
      if (!clean) await ctx.db.delete(existing._id);
      else await ctx.db.patch(existing._id, { tokens: clean, source, updatedAt: Date.now() });
    } else if (clean) {
      await ctx.db.insert("brand", { tokens: clean, source, updatedAt: Date.now() });
    }
    return null;
  },
});

export const set = mutation({
  args: { tokens: v.string() },
  returns: v.null(),
  handler: async (ctx, { tokens }) => {
    await ctx.runMutation(internal.brand.setInternal, { tokens });
    return null;
  },
});

export const clear = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const existing = await readBrand(ctx);
    if (existing) await ctx.db.delete(existing._id);
    return null;
  },
});

/// Learn the brand from a URL: fetch the page and its first stylesheet,
/// extract the design tokens, and (by default) save them as the house brand.
export const learn = action({
  args: { url: v.string(), save: v.optional(v.boolean()) },
  returns: v.object({ tokens: v.string() }),
  handler: async (ctx, { url, save }): Promise<{ tokens: string }> => {
    const cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) throw new Error("Enter a full https:// URL");
    const pageHtml = await fetchPageHtml(cleanUrl);
    if (!pageHtml) throw new Error("Could not reach the site");
    const html = pageHtml.slice(0, 250_000);
    let css = "";
    const link = /<link[^>]+rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["']/i.exec(html)?.[1];
    if (link) {
      try {
        const cssUrl = new URL(link, cleanUrl).toString();
        const cssRes = await fetch(cssUrl, { signal: AbortSignal.timeout(10_000) });
        if (cssRes.ok) css = (await cssRes.text()).slice(0, 250_000);
      } catch {
        // page source alone is still useful
      }
    }
    const tokens = extractBrandTokens(html + "\n" + css);
    if (save !== false) {
      await ctx.runMutation(internal.brand.setInternal, { tokens, source: cleanUrl });
    }
    return { tokens };
  },
});
