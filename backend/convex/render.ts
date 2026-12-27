// Page fetching with an optional headless render step. Set RENDER_URL (and
// optionally RENDER_TOKEN) on the deployment — e.g. a Browserless / Browser
// Ferry endpoint that accepts { url } and returns HTML (or { html }/ { content }).
// When unset, plain fetch is used, so nothing breaks without it.

const UA = "Mozilla/5.0 (compatible; Petrable/1.0)";

export async function renderPage(url: string): Promise<string | null> {
  const endpoint = process.env.RENDER_URL;
  if (!endpoint) return null;
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.RENDER_TOKEN) headers.Authorization = `Bearer ${process.env.RENDER_TOKEN}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const text = await res.text();
    try {
      const json = JSON.parse(text) as { html?: string; content?: string };
      if (typeof json.html === "string") return json.html;
      if (typeof json.content === "string") return json.content;
    } catch {
      // not JSON — treat the body as HTML
    }
    return text;
  } catch {
    return null;
  }
}

/// Full page HTML for a URL: rendered when a render service is configured,
/// else the raw response. Returns null on any failure.
export async function fetchPageHtml(url: string): Promise<string | null> {
  const rendered = await renderPage(url);
  if (rendered) return rendered;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}
