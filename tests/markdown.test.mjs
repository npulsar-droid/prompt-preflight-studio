import test from "node:test";
import assert from "node:assert/strict";
import { renderMarkdown } from "../src/markdown.js";

test("renderMarkdown returns empty string for empty input", () => {
  assert.equal(renderMarkdown(""), "");
  assert.equal(renderMarkdown(null), "");
  assert.equal(renderMarkdown(undefined), "");
});

test("renderMarkdown escapes HTML tags in body text, headings, inline code, lists, and fenced code blocks", () => {
  const input = [
    '# Heading <span data-xss-marker="heading">h</span>',
    "",
    'Hello <span data-xss-marker="body">injected-body</span> & "quotes" \'single\'',
    "",
    'Inline `<span data-xss-marker="inline">injected-inline</span>`',
    "",
    '- Item <span data-xss-marker="list">injected-list</span>',
    "",
    "```txt",
    '<span data-xss-marker="code">injected-code</span>',
    "```",
  ].join("\n");

  const output = renderMarkdown(input);

  // None of the user-supplied <span> elements should appear as raw HTML tags
  assert.equal(output.includes("<span"), false);
  assert.equal(output.includes("</span>"), false);

  // Escaped content should be preserved in each respective Markdown construct
  assert.ok(
    output.includes(
      '<h1>Heading &lt;span data-xss-marker=&quot;heading&quot;&gt;h&lt;/span&gt;</h1>'
    )
  );
  assert.ok(
    output.includes(
      '<p>Hello &lt;span data-xss-marker=&quot;body&quot;&gt;injected-body&lt;/span&gt; &amp; &quot;quotes&quot; &#39;single&#39;</p>'
    )
  );
  assert.ok(
    output.includes(
      '<p>Inline <code>&lt;span data-xss-marker=&quot;inline&quot;&gt;injected-inline&lt;/span&gt;</code></p>'
    )
  );
  assert.ok(
    output.includes(
      '<ul><li>Item &lt;span data-xss-marker=&quot;list&quot;&gt;injected-list&lt;/span&gt;</li></ul>'
    )
  );
  assert.ok(
    output.includes(
      '<pre><code class="lang-txt">&lt;span data-xss-marker=&quot;code&quot;&gt;injected-code&lt;/span&gt;\n</code></pre>'
    )
  );
});

test("renderMarkdown escapes HTML comments and prevents attribute injection in links", () => {
  const commentOutput = renderMarkdown("<!-- 下書きコメント -->");
  assert.equal(commentOutput, "<p>&lt;!-- 下書きコメント --&gt;</p>");

  const linkOutput = renderMarkdown('[<b>label</b>](https://example.com/?a=1&b=2" onclick="x)');
  assert.equal(
    linkOutput,
    '<p><a href="https://example.com/?a=1&amp;b=2&quot; onclick=&quot;x" target="_blank">&lt;b&gt;label&lt;/b&gt;</a></p>'
  );
});

test("renderMarkdown preserves normal Markdown formatting and links with ampersands", () => {
  const input = [
    "# Title",
    "",
    "## Subtitle",
    "",
    "### Section",
    "",
    "This is **bold** and `code` with a [link](https://example.com/search?q=1&lang=ja).",
    "Second line in paragraph.",
    "",
    "- First item",
    "- Second item",
    "",
    "```js",
    'const ok = a < b && c > d;',
    "```",
  ].join("\n");

  const output = renderMarkdown(input);

  assert.ok(output.includes("<h1>Title</h1>"));
  assert.ok(output.includes("<h2>Subtitle</h2>"));
  assert.ok(output.includes("<h3>Section</h3>"));
  assert.ok(
    output.includes(
      '<p>This is <strong>bold</strong> and <code>code</code> with a <a href="https://example.com/search?q=1&amp;lang=ja" target="_blank">link</a>.<br/>Second line in paragraph.</p>'
    )
  );
  assert.ok(output.includes("<ul><li>First item</li><li>Second item</li></ul>"));
  assert.ok(
    output.includes(
      '<pre><code class="lang-js">const ok = a &lt; b &amp;&amp; c &gt; d;\n</code></pre>'
    )
  );
});
