// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { letterJoins, unseparatedCssContent } from "../testing/letter-joins";
import { ResultText } from "./routing/GlobalSearch";
import { PhoneNav } from "./routing/PhoneNav";
import { HelpItems } from "./rail/HelpMenu";

const render = (element: React.ReactElement): Element => {
  const holder = document.createElement("div");
  holder.innerHTML = renderToStaticMarkup(element);
  return holder;
};

const cssFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? cssFiles(join(dir, entry.name)) : entry.name.endsWith(".css") ? [join(dir, entry.name)] : []);

describe("letter-to-letter joins (owner QA m-1)", () => {
  it("finds the joins the QA report saw", () => {
    expect(letterJoins(render(createElement("h3", null, createElement("span", null, "People"), createElement("span", null, "Members"))))).toEqual(["People|Members"]);
    expect(letterJoins(render(createElement("p", null, "For", createElement("b", null, "openbot.gogroth.com"))))).toEqual(["For|openbot.gogroth.com"]);
    expect(letterJoins(render(createElement("div", null, createElement("span", null, "Bot"), " ", createElement("span", null, "generates"))))).toEqual([]);
    expect(letterJoins(render(createElement("div", null, createElement("span", null, "Image Update"), createElement("span", { "aria-hidden": true }, "checks"))))).toEqual([]);
  });

  it("finds none in the frame's own text", () => {
    expect(letterJoins(render(createElement(ResultText, { name: "Infra DNS Bot", line: "Automation: Check Zoho Desk for DNS tickets" })))).toEqual([]);
    expect(letterJoins(render(createElement(ResultText, { name: "ana@example.test", line: "Member", wrap: true })))).toEqual([]);
    expect(letterJoins(render(createElement(PhoneNav, { at: "home" })))).toEqual([]);
    const none = () => {};
    expect(letterJoins(render(createElement("div", { role: "menu" }, createElement(HelpItems, { onPick: () => none, onSearch: none, onShortcuts: none, onHelpCenter: none }))))).toEqual([]);
  });

  it("gives every text drawn by Growth99's CSS a separated alternative", () => {
    expect(unseparatedCssContent('a::after { content: "Members"; } b::after { content: "Members" / ""; } c::after { content: " Bots"; } d::after { content: ""; }')).toEqual(['"Members"']);
    const root = join(process.cwd(), "growth99/src/theme/");
    const problems = cssFiles(root).flatMap((file) => unseparatedCssContent(readFileSync(file, "utf8")).map((rule) => `${file.slice(root.length)}: ${rule}`));
    expect(problems).toEqual([]);
  });
});
