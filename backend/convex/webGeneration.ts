// A model answer can be complete HTML even if it forgot the file delimiters.
// These checks catch broken output. Run untrusted previews in isolation.
type SiteFile = { path: string; content: string };

function unfence(source: string): string {
  const trimmed = source.trim();
  const fenced = /^(```|~~~)[^\n]*\n([\s\S]+)\n[ \t]*\1$/.exec(trimmed);
  return fenced ? fenced[2].trim() : trimmed;
}

function attribute(tag: string, name: string): string | undefined {
  const value = new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag);
  return value ? (value[1] ?? value[2] ?? value[3]).trim() : undefined;
}

function checkPage(html: string, paths?: Set<string>) {
  const page = html.replace(/<!--[\s\S]*?-->/g, "").trim();
  const body = /<body\b[^>]*>([\s\S]*?)<\/body\s*>\s*<\/html\s*>$/i.exec(page);
  if (!/^(?:<!doctype\s+html[^>]*>\s*)?<html\b[^>]*>/i.test(page) ||
      !body?.[1].trim() || (page.match(/<\/html\s*>/gi)?.length ?? 0) !== 1) {
    throw new Error("Expected one complete HTML document with a non-empty body");
  }
  for (const element of ["script", "style"]) {
    const open = page.match(new RegExp("<" + element + "(?:\\s|>)", "gi")) ?? [];
    const close = page.match(new RegExp("</" + element + "\\s*>", "gi")) ?? [];
    if (open.length !== close.length) throw new Error("Incomplete script or style element");
  }
  for (const tag of page.match(/<(?:script|link)\b[^>]*>/gi) ?? []) {
    const script = /^<script\b/i.test(tag);
    if (!script && !attribute(tag, "rel")?.toLowerCase().split(/\s+/).includes("stylesheet")) continue;
    const ref = attribute(tag, script ? "src" : "href");
    if (script && ref === undefined) continue;
    if (!ref) throw new Error("Empty script or stylesheet reference");
    if (/^data:/i.test(ref)) continue;
    if (!paths) throw new Error("Use inline JavaScript and CSS for a single-file website");
    if (/^(?:https?:)?\/\//i.test(ref)) continue;
    const path = ref.split(/[?#]/)[0].replace(/^(?:\.\/|\/)/, "");
    if (!paths.has(path)) throw new Error("A local script or stylesheet is missing");
  }
}

export function unwrapSiteHtml(raw: string): string {
  const html = unfence(raw.replace(/\r\n?/g, "\n"));
  checkPage(html);
  return html;
}

// File paths travel through a Linux shell to prepare directories in the sandbox.
// Accept only ordinary relative paths, even for files the page never references.
export function parseWebFiles(raw: string): SiteFile[] {
  const text = raw.replace(/\r\n?/g, "\n");
  const markers = [...text.matchAll(/^[ \t]*===[ \t]*(?:FILE[ \t]*:([^\n=]+)|END[ \t]+FILE)[ \t]*===[ \t]*$/gim)];
  if (markers.length !== (text.match(/^[ \t]*===[ \t]*(?:FILE\b|END[ \t]+FILE\b)/gim)?.length ?? 0)) {
    throw new Error("Malformed generated file marker");
  }
  if (!markers.length) {
    const page = text.replace(/^(?:(?:APP_NAME|APP_EMOJI|SUMMARY):[^\n]*\n|\s*\n)*/i, "");
    const content = unfence(page);
    checkPage(content, new Set(["index.html"]));
    return [{ path: "index.html", content }];
  }
  const files: SiteFile[] = [];
  const paths = new Set<string>();
  for (let i = 0; i < markers.length; i += 2) {
    const start = markers[i], end = markers[i + 1];
    if (!start[1] || !end || end[1]) throw new Error("Incomplete generated file block");
    const path = start[1].trim().replace(/^\.\//, "");
    if (!path.split("/").every(part => /^[a-z0-9_-][a-z0-9_.-]*$/i.test(part)) || paths.has(path)) {
      throw new Error("Invalid or duplicate generated file path");
    }
    const content = unfence(text.slice(start.index! + start[0].length, end.index));
    if (!content) throw new Error("Empty generated file");
    paths.add(path);
    files.push({ path, content });
  }
  const index = files.find(file => file.path === "index.html");
  if (!index) throw new Error("The generated app is missing index.html");
  checkPage(index.content, paths);
  return files;
}
