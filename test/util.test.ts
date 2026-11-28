import { test } from "node:test";
import assert from "node:assert/strict";
import { detect, esc, extOf, json, parsePath, wantsHtml } from "../src/util";
import { ID, UUID } from "./kv";

test("esc escapes html metacharacters and quotes", () => {
  assert.equal(esc(`<script>"a" & 'b'</script>`), "&#60;script&#62;&#34;a&#34; &#38; &#39;b&#39;&#60;/script&#62;");
  assert.equal(esc("plain"), "plain");
});

test("json builds a JSON response with status", async () => {
  const r = json({ a: 1 }, 418);
  assert.equal(r.status, 418);
  assert.equal(r.headers.get("Content-Type"), "application/json");
  assert.deepEqual(await r.json(), { a: 1 });
  assert.equal(json({}).status, 200);
});

test("parsePath accepts word ids and uuids, with optional ext and /raw", () => {
  assert.deepEqual(parsePath(`/${ID}`), { raw: false, id: ID, ext: "" });
  assert.deepEqual(parsePath(`/${ID}.py`), { raw: false, id: ID, ext: "py" });
  assert.deepEqual(parsePath(`/${ID}/raw`), { raw: true, id: ID, ext: "" });
  assert.deepEqual(parsePath(`/${ID}.md/raw`), { raw: true, id: ID, ext: "md" });
  assert.deepEqual(parsePath(`/${ID}/`), { raw: false, id: ID, ext: "" });
  assert.deepEqual(parsePath(`/${UUID}`), { raw: false, id: UUID, ext: "" });
  assert.equal(parsePath(`/${UUID}.JSON`)?.ext, "json");
});

test("parsePath lowercases ids", () => {
  assert.equal(parsePath("/Quiet-Otter-Lamp-River")?.id, ID);
});

test("parsePath rejects everything else", () => {
  for (const p of [
    "/", "/favicon.ico", "/abc", "/a-b-c", "/a-b-c-d-e", `/raw/${ID}`, `/raw/${UUID}`,
    `/${ID}/raw/x`, `/${ID}.`, `/${ID}.waytoolongext`, "/quiet-otter-lamp-1iver", "/../etc/passwd",
    `/${UUID}0`, "/123e4567-e89b-12d3-a456-42661417400",
  ]) assert.equal(parsePath(p), null, p);
});

test("wantsHtml follows the Accept header, not the user agent", () => {
  const r = (h: Record<string, string>) => new Request("https://x/", { headers: h });
  assert.equal(wantsHtml(r({ Accept: "text/html,application/xhtml+xml" })), true);
  assert.equal(wantsHtml(r({ Accept: "*/*" })), false);
  assert.equal(wantsHtml(r({ "User-Agent": "Mozilla/5.0" })), false);
  assert.equal(wantsHtml(r({})), false);
});

test("extOf takes the dotted extension, lowercased", () => {
  assert.equal(extOf("main.py"), "py");
  assert.equal(extOf("A.TAR.GZ"), "gz");
  assert.equal(extOf(".py"), "py");
  assert.equal(extOf("Makefile"), "");
  assert.equal(extOf("x."), "");
  assert.equal(extOf("x.toolongextension"), "");
  assert.equal(extOf(""), "");
  assert.equal(extOf(null), "");
});

test("detect: shebangs", () => {
  assert.equal(detect("#!/bin/bash\necho hi\n"), "sh");
  assert.equal(detect("#!/usr/bin/env python3\nprint(1)\n"), "py");
  assert.equal(detect("#!/usr/bin/env -S node --flag\n"), "js");
  assert.equal(detect("#!/usr/bin/perl\n"), "pl");
  assert.equal(detect("#!/usr/bin/awk -f\n"), ""); // unknown interpreter: no guess
});

test("detect: json only when it actually parses", () => {
  assert.equal(detect('{"a": [1, 2]}'), "json");
  assert.equal(detect("  [1, 2, 3]\n"), "json");
  assert.equal(detect("{not json}"), "");
  assert.equal(detect("[ ] is an empty list"), "");
});

test("detect: html and xml", () => {
  assert.equal(detect("<!DOCTYPE html><html></html>"), "html");
  assert.equal(detect("\n<html lang=en>"), "html");
  assert.equal(detect('<?xml version="1.0"?><a/>'), "xml");
  assert.equal(detect("<b>just a fragment</b>"), "");
});

test("detect: markdown needs a heading first plus another tell", () => {
  assert.equal(detect("# Title\n\n## Section\ntext"), "md");
  assert.equal(detect("# Title\n\n- a\n- b\n"), "md");
  assert.equal(detect("# Title\n\n1. one\n2. two\n"), "md");
  assert.equal(detect("# Title\n\n| a | b |\n|---|---|\n"), "md");
  assert.equal(detect("# Title\n\n```py\nx\n```\n"), "md");
  assert.equal(detect("# Title only\n"), "");
  assert.equal(detect("## Not first-level but fine\n- x"), "md");
});

test("detect: scripts with # comments are not markdown", () => {
  assert.equal(detect("# build it\necho hi\n# more\nls\n"), "");
  assert.equal(detect("# comment\nx = 1\n# another\ny = 2\n"), "");
});

test("detect: plain text and empty input", () => {
  assert.equal(detect("just some words here\n"), "");
  assert.equal(detect(""), "");
});

test("detect: shebang wins over json/markdown heuristics", () => {
  assert.equal(detect("#!/bin/sh\n# Title\n## Sub\n- x\n"), "sh");
});
