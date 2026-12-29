import test from "node:test";
import assert from "node:assert/strict";
import { TAB_GAP, tabWidth, tabTitle } from "../signal/mods/signal/tab-strip.js";

test("five targets fit down to 436 layout pixels, then scroll rather than shrink", () => {
  for (const width of [436, 562.5, 800, 1400]) {
    const tab = tabWidth(width, 5);
    assert.ok(tab >= 84 && 5 * tab + 4 * TAB_GAP <= width);
  }
  assert.equal(tabWidth(435, 5), 84);
  assert.equal(tabWidth(562, 6), 90);
  assert.equal(tabWidth(562, 1), 230);
  assert.equal(tabWidth(0, 0), 84);
});

test("only shorten automatic Pi titles with a nonempty suffix", () => {
  assert.equal(tabTitle("π - project", false), "project");
  assert.equal(tabTitle("π - project", true), "π - project");
  assert.equal(tabTitle("π - ", false), "π - ");
  assert.equal(tabTitle("notes π - project", false), "notes π - project");
});
