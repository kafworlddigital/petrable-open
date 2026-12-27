// Shared design-token extraction. Used both when reverse-engineering a live
// page and when "learning" a house brand from a URL.

/// Pull design tokens (colours, type scale, spacing scale, radii) out of raw
/// HTML/CSS. Spacing/type scales are what make a clone feel faithful rather
/// than merely similarly-coloured.
export function extractBrandTokens(text: string): string {
  const colors = new Set<string>();
  for (const m of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) colors.add(m[0].toLowerCase());
  for (const m of text.matchAll(/rgba?\([^)]+\)/g)) colors.add(m[0].replace(/\s+/g, ""));
  const fonts = new Set<string>();
  for (const m of text.matchAll(/font-family\s*:\s*([^;}"']+)/gi)) fonts.add(m[1].trim());
  const sizes = new Set<string>();
  for (const m of text.matchAll(/font-size\s*:\s*([^;}"']+)/gi)) sizes.add(m[1].trim());
  const spacing = new Set<string>();
  for (const m of text.matchAll(/(?:padding|margin|gap|row-gap|column-gap)\s*:\s*([^;}"']+)/gi)) {
    for (const part of m[1].split(/\s+/)) {
      const v = part.trim();
      if (/^[\d.]+(px|rem|em|%)$/.test(v)) spacing.add(v);
    }
  }
  const radii = new Set<string>();
  for (const m of text.matchAll(/border-radius\s*:\s*([^;}"']+)/gi)) radii.add(m[1].trim().slice(0, 40));
  const pick = (s: Set<string>, n: number) => Array.from(s).slice(0, n).join(", ") || "(none found)";
  return [
    "colours: " + pick(colors, 24),
    "font families: " + pick(fonts, 8),
    "font sizes: " + pick(sizes, 10),
    "spacing scale: " + pick(spacing, 16),
    "border radii: " + pick(radii, 8),
  ].join("\n");
}
