import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "..");

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (name === "__tests__" || name === "node_modules") continue;
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(tsx?|css)$/.test(name)) out.push(path);
  }
  return out;
}

const sources = files(SRC).filter((f) => !f.includes(`${join("lib", "forecast")}`));
const read = (path: string): string => readFileSync(path, "utf8");

/** Source conventions for screens and components, checked across every file outside the engine. */
describe("source conventions", () => {
  it("draws no single-edge accent borders and no small labels stacked above headings", () => {
    const banned = /border-(left|right|inline-start|inline-end)\s*:|border-[lrse]-[248]\b|\b(eyebrow|kicker|overline)\b/i;
    expect(sources.filter((f) => banned.test(read(f)))).toEqual([]);
  });

  it("writes no em or en dash", () => {
    const dashes = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
    expect(sources.filter((f) => dashes.test(read(f)))).toEqual([]);
  });

  it("keeps raw colours in the tokens file only", () => {
    const offenders = sources.filter((f) => !f.endsWith("tokens.css") && /#[0-9a-fA-F]{3,8}\b|\brgba?\(/.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("caps no running text narrower than its column", () => {
    expect(sources.filter((f) => /max-width\s*:\s*\d+(\.\d+)?(ch|px)/.test(read(f)))).toEqual([]);
  });

  it("builds screens from library parts, with no raw form controls outside src/ui", () => {
    const outside = sources.filter((f) => f.endsWith(".tsx") && !f.includes(`${join("src", "ui")}`) && !f.includes(`${join("src", "test")}`));
    const raw = outside.filter((f) => /<(button|select|textarea)\b|<input\b(?![^>]*type="file")/.test(read(f)));
    expect(raw).toEqual([]);
  });
});
