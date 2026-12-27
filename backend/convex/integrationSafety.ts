// Operator-only credential binding. Configure PETRABLE_PROVIDER_KEY_ORIGINS as
// a JSON object of ENV_NAME -> HTTPS origin, for example:
// {"EXAMPLE_MODEL_API_KEY":"https://models.example.invalid"}
// These are names/origins, never credential values. An empty keyEnv is keyless.
export const PROVIDER_KEY_ORIGINS_ENV = "PETRABLE_PROVIDER_KEY_ORIGINS";

export function validateCustomProviderEndpoint(
  rawUrl: string,
  rawKeyEnv: string,
  configuredOrigins: string | undefined
): { url: string; keyEnv: string } {
  let url: URL;
  try { url = new URL(rawUrl.trim()); }
  catch { throw new Error("The endpoint must be an HTTPS URL"); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) {
    throw new Error("The endpoint must be HTTPS without URL credentials or a fragment");
  }
  const keyEnv = rawKeyEnv.trim();
  if (!keyEnv) return { url: url.href, keyEnv: "" };
  if (!/^[A-Z][A-Z0-9_]*$/.test(keyEnv)) {
    throw new Error("Key name must be UPPER_SNAKE_CASE, or empty for a keyless endpoint");
  }
  let bindings: unknown;
  try { bindings = JSON.parse(configuredOrigins ?? ""); }
  catch { throw new Error(`Keyed custom providers require an operator JSON origin binding in ${PROVIDER_KEY_ORIGINS_ENV}`); }
  if (!bindings || typeof bindings !== "object" || Array.isArray(bindings) ||
      !Object.hasOwn(bindings, keyEnv)) {
    throw new Error(`This key name is not bound to an HTTPS origin in ${PROVIDER_KEY_ORIGINS_ENV}`);
  }
  const binding = (bindings as Record<string, unknown>)[keyEnv];
  let allowed: URL;
  try {
    if (typeof binding !== "string") throw new Error();
    allowed = new URL(binding);
  } catch { throw new Error(`${PROVIDER_KEY_ORIGINS_ENV} must map key names to HTTPS origins`); }
  if (allowed.protocol !== "https:" || allowed.username || allowed.password ||
      allowed.pathname !== "/" || allowed.search || allowed.hash || allowed.origin !== url.origin) {
    throw new Error(`This endpoint origin is not authorised for that key in ${PROVIDER_KEY_ORIGINS_ENV}`);
  }
  return { url: url.href, keyEnv };
}

export class GitHubResponseError extends Error {
  constructor(readonly status: number) { super(`GitHub request failed (${status})`); }
}

export function isGitHubNotFound(error: unknown): boolean {
  return error instanceof GitHubResponseError && error.status === 404;
}

type GitHubRequester = (path: string, init?: RequestInit) => Promise<any>;
const repositoryPath = (owner: string, repo: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

export async function requirePrivateGitHubRepository(
  request: GitHubRequester,
  owner: string,
  repo: string,
  createIfMissing = false
): Promise<void> {
  const path = repositoryPath(owner, repo);
  let metadata;
  try { metadata = await request(path); }
  catch (error) {
    if (!createIfMissing || !isGitHubNotFound(error)) throw error;
    await request("/user/repos", {
      method: "POST",
      body: JSON.stringify({ name: repo, private: true, auto_init: false }),
    });
    // Creation intent does not establish actual visibility or destination.
    metadata = await request(path);
  }
  if (metadata?.private !== true || typeof metadata?.full_name !== "string" ||
      metadata.full_name.toLowerCase() !== `${owner}/${repo}`.toLowerCase()) {
    throw new Error("GitHub sync requires a verified private destination repository");
  }
}

export function encodeGitHubContentPath(path: string): string {
  const parts = path.split("/");
  if (path.includes("\\") || parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("GitHub sync requires relative file paths without traversal");
  }
  return parts.map(encodeURIComponent).join("/");
}

export async function writePrivateGitHubContent(
  request: GitHubRequester,
  owner: string,
  repo: string,
  path: string,
  body: Record<string, unknown>
): Promise<void> {
  // Recheck before each write, including when visibility changes during sync.
  await requirePrivateGitHubRepository(request, owner, repo);
  await request(`${repositoryPath(owner, repo)}/contents/${encodeGitHubContentPath(path)}`, {
    method: "PUT", body: JSON.stringify(body),
  });
}
