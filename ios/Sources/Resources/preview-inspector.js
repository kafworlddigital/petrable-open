/* Opt-in, main-frame metadata only. No event payloads leave the native bridge. */
(function installPreviewInspector(config) {
  "use strict";
  if (!config || typeof config.session !== "string" || config.session.length !== 36 ||
      typeof config.handler !== "string" || window.top !== window.self) return;
  const local = config.localHTML === true;
  if (local ? location.href !== "about:blank" : location.origin !== config.origin) return;
  const bridge = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers[config.handler];
  if (!bridge || typeof bridge.postMessage !== "function") return;
  const installedKey = "__petrablePreviewMetadataInstalled";
  if (window[installedKey]) return;
  Object.defineProperty(window, installedKey, { value: true });

  const maximumEvents = 200;
  const methods = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "CONNECT", "TRACE"]);
  let count = 0;
  const now = () => {
    try {
      const value = typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now() : Date.now();
      return Number.isFinite(value) ? value : 0;
    } catch (_) { return 0; }
  };
  const duration = start => Math.min(600000, Math.max(0, Math.round(now() - start)));
  const methodName = value => {
    if (typeof value !== "string" || value.length > 16) return "OTHER";
    const upper = value.toUpperCase();
    return methods.has(upper) ? upper : "OTHER";
  };
  const hostFor = value => {
    try {
      let raw;
      if (typeof value === "string") raw = value;
      else if (typeof URL === "function" && value instanceof URL) raw = value.href;
      else if (typeof Request === "function" && value instanceof Request) raw = value.url;
      else return "";
      const url = new URL(raw, location.href);
      const host = url.hostname.toLowerCase();
      return ["http:", "https:"].includes(url.protocol) && host.length <= 253 &&
        /^[a-z0-9.\-:\[\]]+$/.test(host) ? host : "";
    } catch (_) { return ""; }
  };
  const post = fields => {
    if (count >= maximumEvents) return;
    count += 1;
    try { bridge.postMessage({ v: 1, session: config.session, ...fields }); } catch (_) {}
  };
  const network = (transport, method, host, status, start) => {
    const code = Number.isInteger(status) && status >= 0 && status <= 599 ? status : 0;
    post({ kind: "network", transport, method, host, status: code, durationMs: duration(start) });
  };

  // Preserve normal console behaviour without inspecting/coercing any argument.
  for (const level of ["log", "debug", "info", "warn", "error"]) {
    const original = window.console && window.console[level];
    if (typeof original !== "function") continue;
    window.console[level] = function (...args) {
      post({ kind: "console", level });
      return Reflect.apply(original, this, args);
    };
  }
  window.addEventListener("error", () => post({ kind: "javascript-error" }));
  window.addEventListener("unhandledrejection", () => post({ kind: "javascript-error" }));

  if (typeof window.fetch === "function") {
    const original = window.fetch;
    window.fetch = function (...args) {
      let method = "GET", host = "";
      try {
        host = hostFor(args[0]);
        if (args[1] && args[1].method !== undefined) method = methodName(args[1].method);
        else if (typeof Request === "function" && args[0] instanceof Request) method = methodName(args[0].method);
      } catch (_) { method = "OTHER"; }
      const start = now();
      let result;
      try { result = Reflect.apply(original, this, args); }
      catch (error) { network("fetch", method, host, 0, start); throw error; }
      return result.then(response => {
        network("fetch", method, host, response.status, start);
        return response;
      }, error => { network("fetch", method, host, 0, start); throw error; });
    };
  }

  if (typeof window.XMLHttpRequest === "function") {
    const prototype = window.XMLHttpRequest.prototype;
    const originalOpen = prototype.open;
    const originalSend = prototype.send;
    const requests = new WeakMap();
    prototype.open = function (...args) {
      const result = Reflect.apply(originalOpen, this, args);
      requests.set(this, { method: methodName(args[0]), host: hostFor(args[1]) });
      return result;
    };
    prototype.send = function (...args) {
      const metadata = requests.get(this) || { method: "OTHER", host: "" };
      const start = now();
      let complete = false;
      const finish = () => {
        if (complete) return;
        complete = true;
        let status = 0;
        try { status = this.status; } catch (_) {}
        network("xhr", metadata.method, metadata.host, status, start);
      };
      this.addEventListener("loadend", finish, { once: true });
      try { return Reflect.apply(originalSend, this, args); }
      catch (error) {
        this.removeEventListener("loadend", finish);
        finish();
        throw error;
      }
    };
  }
  // Ready is separate from the bounded event budget and contains no page data.
  try { bridge.postMessage({ v: 1, session: config.session, kind: "ready" }); } catch (_) {}
})(typeof __PETRABLE_PREVIEW_INSPECTOR_CONFIG__ === "object" ? __PETRABLE_PREVIEW_INSPECTOR_CONFIG__ : null);
