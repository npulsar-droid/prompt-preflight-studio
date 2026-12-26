import test from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown, sanitizeLinkUrl } from "../src/markdown.js";

test("renderMarkdown allows https, http, and mailto links with rel=noopener noreferrer", () => {
  const httpsHtml = renderMarkdown("[safe link](https://example.com)");
  assert.match(httpsHtml, /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">safe link<\/a>/);

  const httpHtml = renderMarkdown("[http link](http://example.com/docs)");
  assert.match(httpHtml, /<a href="http:\/\/example\.com\/docs" target="_blank" rel="noopener noreferrer">http link<\/a>/);

  const mailtoHtml = renderMarkdown("[email](mailto:user@example.com)");
  assert.match(mailtoHtml, /<a href="mailto:user@example\.com" target="_blank" rel="noopener noreferrer">email<\/a>/);
});

test("renderMarkdown blocks javascript, data, and vbscript schemes regardless of casing", () => {
  const unsafeInputs = [
    ["[test link](javascript:0)", "test link"],
    ["[mixed case](JaVaScRiPt:0)", "mixed case"],
    ["[data link](data:text/plain,marker)", "data link"],
    ["[vbscript link](vbscript:0)", "vbscript link"],
    ["[file link](file:///etc/passwd)", "file link"],
  ];

  for (const [markdown, expectedLabel] of unsafeInputs) {
    const html = renderMarkdown(markdown);
    assert.doesNotMatch(html, /<a\b/i, `Expected no anchor tag for: ${markdown}`);
    assert.ok(html.includes(expectedLabel), `Expected label to be preserved for: ${markdown}`);
  }
});

test("renderMarkdown blocks unsafe schemes obfuscated with whitespace or ASCII control characters", () => {
  const obfuscatedInputs = [
    "[leading space](   javascript:0)",
    "[tab prefix](\t\njavascript:0)",
    "[embedded tab](java\tscript:0)",
    "[null byte](\u0000javascript:0)",
    "[data with spaces]( \r\n data:text/html,test)",
  ];

  for (const markdown of obfuscatedInputs) {
    const html = renderMarkdown(markdown);
    assert.doesNotMatch(html, /<a\b/i, `Expected no anchor tag for: ${markdown}`);
    assert.doesNotMatch(html, /href=/i, `Expected no href attribute for: ${markdown}`);
  }
});

test("renderMarkdown handles malformed URLs and encodes HTML attribute characters in valid URLs", () => {
  const malformedHtml = renderMarkdown("[broken](not a valid url)");
  assert.doesNotMatch(malformedHtml, /<a\b/i);
  assert.ok(malformedHtml.includes("broken"));

  const escapedLabelHtml = renderMarkdown("[<b>bad</b>](javascript:0)");
  assert.doesNotMatch(escapedLabelHtml, /<a\b/i);
  assert.ok(escapedLabelHtml.includes("&lt;b&gt;bad&lt;/b&gt;"));

  const queryHtml = renderMarkdown('[query](https://example.com/search?a=1&b="2")');
  assert.match(
    queryHtml,
    /<a href="https:\/\/example\.com\/search\?a=1&amp;b=&quot;2&quot;" target="_blank" rel="noopener noreferrer">query<\/a>/
  );
});

test("renderMarkdown preserves formatting markers in destinations and renders formatting in labels", () => {
  const html = renderMarkdown("- [**bold** and `code`](https://example.com/**path**?q=`value`)");
  assert.equal(
    html,
    '<ul><li><a href="https://example.com/**path**?q=`value`" target="_blank" rel="noopener noreferrer"><strong>bold</strong> and <code>code</code></a></li></ul>'
  );
});

test("renderMarkdown formats rejected link labels while still escaping their HTML", () => {
  assert.equal(
    renderMarkdown("[**<b>注意</b>** and `<mark>code</mark>`](javascript:0)"),
    "<p><strong>&lt;b&gt;注意&lt;/b&gt;</strong> and <code>&lt;mark&gt;code&lt;/mark&gt;</code></p>"
  );
});

test("renderMarkdown preserves literal link markers in text, code blocks, and destinations", () => {
  const html = renderMarkdown("@@LINK_URL_0@@ [link](https://example.com/@@CODEBLOCK_0@@)\n\n```\n@@LINK_URL_0@@\n```");
  assert.equal(
    html,
    '<p>@@LINK_URL_0@@ <a href="https://example.com/@@CODEBLOCK_0@@" target="_blank" rel="noopener noreferrer">link</a></p>\n<pre><code class="lang-">@@LINK_URL_0@@\n</code></pre>'
  );
});

test("renderMarkdown escapes raw HTML in allowed link labels while preserving inline formatting", () => {
  const xssLabelHtml = renderMarkdown("[<img src=x onerror=alert(1)>](https://example.com)");
  assert.equal(
    xssLabelHtml,
    '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">&lt;img src=x onerror=alert(1)&gt;</a></p>'
  );

  const formattedHtml = renderMarkdown(
    "[**<b>bold</b>** and `<mark>code</mark>`](https://example.com)"
  );
  assert.equal(
    formattedHtml,
    '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer"><strong>&lt;b&gt;bold&lt;/b&gt;</strong> and <code>&lt;mark&gt;code&lt;/mark&gt;</code></a></p>'
  );
});

test("renderMarkdown escapes raw HTML in paragraphs, headings, lists, and code blocks", () => {
  const md = [
    "# Heading <script>alert(1)</script>",
    "",
    "Text with <img src=x onerror=alert(1)> and **bold**.",
    "",
    "- Item <svg onload=alert(1)>",
    "",
    "```html",
    "<img src=x onerror=alert(1)>",
    "```",
  ].join("\n");

  const html = renderMarkdown(md);
  assert.equal(
    html,
    [
      "<h1>Heading &lt;script&gt;alert(1)&lt;/script&gt;</h1>",
      "<p>Text with &lt;img src=x onerror=alert(1)&gt; and <strong>bold</strong>.</p>",
      "<ul><li>Item &lt;svg onload=alert(1)&gt;</li></ul>",
      '<pre><code class="lang-html">&lt;img src=x onerror=alert(1)&gt;\n</code></pre>',
    ].join("\n")
  );
});

test("renderMarkdown prevents code block tokens from expanding inside rejected link labels", () => {
  const html = renderMarkdown(
    "[@@CODEBLOCK_0@@](javascript:0)\n\n```\n<b>code</b>\n```"
  );
  assert.equal(
    html,
    '<p>@@CODEBLOCK_0@@</p>\n<pre><code class="lang-">&lt;b&gt;code&lt;/b&gt;\n</code></pre>'
  );
});

test("sanitizeLinkUrl trims valid URLs and rejects invalid inputs", () => {
  assert.equal(sanitizeLinkUrl("  https://example.com/path  "), "https://example.com/path");
  assert.equal(sanitizeLinkUrl("HTTPS://example.com"), "HTTPS://example.com");
  assert.equal(sanitizeLinkUrl("mailto:team@example.com"), "mailto:team@example.com");
  assert.equal(sanitizeLinkUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeLinkUrl("JaVaScRiPt:0"), null);
  assert.equal(sanitizeLinkUrl("data:text/plain,marker"), null);
  assert.equal(sanitizeLinkUrl(""), null);
  assert.equal(sanitizeLinkUrl("   "), null);
  assert.equal(sanitizeLinkUrl(null), null);
});
