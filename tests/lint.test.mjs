import test from "node:test";
import assert from "node:assert/strict";
import { estimateTokens, lintMarkdown } from "../src/lint.js";

test("estimateTokens handles empty, ASCII, and Japanese text", () => {
  assert.equal(estimateTokens(""), 0);
  assert.ok(estimateTokens("hello world") > 0);
  assert.ok(estimateTokens("こんにちは世界") > estimateTokens("hi"));
});

test("lintMarkdown flags bare dollar signs outside inline code", () => {
  const issues = lintMarkdown("価格は $100 です。\n`$HOME` は安全です。");
  assert.equal(issues.filter((i) => i.rule === "bare-dollar").length, 1);
  assert.equal(issues[0].line, 1);
});

test("lintMarkdown flags local user paths and ignores fenced code blocks", () => {
  const sample = "path: /Users/alice/notes.md\n```\n/Users/bob/example\n```";
  const issues = lintMarkdown(sample);
  assert.equal(issues.filter((i) => i.rule === "local-path").length, 1);
  assert.equal(issues[0].severity, "error");
});

test("lintMarkdown detects unclosed code fence", () => {
  const issues = lintMarkdown("```js\nconsole.log(1)");
  assert.equal(issues.some((i) => i.rule === "unclosed-fence"), true);
});
