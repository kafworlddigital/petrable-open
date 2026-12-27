"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { encodeGitHubContentPath, GitHubResponseError, isGitHubNotFound,
  requirePrivateGitHubRepository, writePrivateGitHubContent } from "./integrationSafety";

// Push a project's generated files to a GitHub repo. Set the token once on
// the deployment:  npx convex env set GITHUB_TOKEN <your-token>
// The token needs "repo" scope. It never reaches the app.

function token(): string {
  const t = process.env.GITHUB_TOKEN;
  if (!t) throw new Error("GITHUB_TOKEN is not set on the Convex deployment");
  return t;
}

function repoSlug(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  return s || "petrable-app";
}

async function gh(path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    redirect: "error",
    headers: {
      Authorization: `Bearer ${token()}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "Petrable",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new GitHubResponseError(res.status);
  }
  return res.status === 204 ? null : res.json();
}

export const sync = action({
  args: {
    projectId: v.id("projects"),
    repoName: v.optional(v.string()),
    isPrivate: v.optional(v.boolean()),
  },
  returns: v.object({ url: v.string(), repo: v.string(), files: v.number() }),
  handler: async (
    ctx,
    { projectId, repoName, isPrivate }
  ): Promise<{ url: string; repo: string; files: number }> => {
    if (isPrivate === false) throw new Error("GitHub sync supports private destinations only");
    const project = await ctx.runQuery(internal.projects.getInternal, { id: projectId });
    if (!project) throw new Error("Project not found");
    const files = await ctx.runQuery(internal.files.getAll, { projectId });
    if (!files.length) throw new Error("Nothing to sync yet — build the app first");

    const user = await gh("/user");
    const owner: string = user.login;
    const repo = repoSlug(repoName || project.name || "petrable-app");

    await requirePrivateGitHubRepository(gh, owner, repo, true);

    for (const f of files) {
      const path = encodeGitHubContentPath(f.path);
      let sha: string | undefined;
      try {
        const existing = await gh(`/repos/${owner}/${repo}/contents/${path}`);
        if (typeof existing?.sha !== "string" || !existing.sha) throw new Error("GitHub returned no existing file revision");
        sha = existing.sha;
      } catch (error) {
        if (!isGitHubNotFound(error)) throw error;
      }
      await writePrivateGitHubContent(gh, owner, repo, f.path, {
          message: "Sync from Petrable",
          content: Buffer.from(f.content, "utf8").toString("base64"),
          ...(sha ? { sha } : {}),
      });
    }

    return { url: `https://github.com/${owner}/${repo}`, repo: `${owner}/${repo}`, files: files.length };
  },
});
