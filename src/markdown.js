const ALLOWED_LINK_SCHEMES = new Set(["https:", "http:", "mailto:"]);

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return ch;
    }
  });
}

/**
 * Validate a candidate Markdown link URL against the explicit scheme allowlist.
 * Returns the cleaned URL string when allowed, or null otherwise.
 */
export function sanitizeLinkUrl(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return null;

  try {
    const parsed = new URL(cleaned);
    if (!ALLOWED_LINK_SCHEMES.has(parsed.protocol)) {
      return null;
    }
    return cleaned;
  } catch {
    return null;
  }
}

/**
 * Lightweight Markdown-to-HTML renderer (v0.1 MVP).
 * Intentionally minimal regex implementation to keep zero external dependencies.
 */
export function renderMarkdown(source) {
  if (!source) return "";

  let codeBlockToken = "@@CODEBLOCK_";
  while (source.includes(codeBlockToken)) codeBlockToken += "_";

  let linkOpenToken = "@@LINK_OPEN_";
  while (source.includes(linkOpenToken)) linkOpenToken += "_";

  let linkCloseToken = "@@LINK_CLOSE@@";
  while (source.includes(linkCloseToken)) linkCloseToken = `${linkCloseToken}_`;

  const codeBlocks = [];
  let html = source.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code class="lang-${lang}">${escapeHtml(code)}</code></pre>`);
    return `${codeBlockToken}${idx}@@`;
  });

  // Validate links and isolate generated anchor tags before escaping raw HTML
  // and applying inline formatting.
  const linkOpenTags = [];
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, label, url) => {
    if (label.includes(codeBlockToken) || url.includes(codeBlockToken)) {
      return match;
    }

    const safeUrl = sanitizeLinkUrl(url);
    if (!safeUrl) return label;

    const idx =
      linkOpenTags.push(
        `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">`
      ) - 1;
    return `${linkOpenToken}${idx}@@${label}${linkCloseToken}`;
  });

  // Escape all input-derived HTML before generating Markdown formatting tags.
  html = escapeHtml(html);

  // Headings
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");

  // Bold & inline code
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // Bullet lists
  html = html.replace(/^(?:- (.+)(?:\n|$))+/gm, (block) => {
    const items = block
      .trim()
      .split("\n")
      .map((line) => `<li>${line.replace(/^- /, "")}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  });

  // Paragraphs
  const standaloneCodeBlockRe = new RegExp(`^${codeBlockToken}\\d+@@$`);
  html = html
    .split(/\n{2,}/)
    .map((chunk) => {
      const trimmed = chunk.trim();
      if (!trimmed) return "";
      if (/^<(h[1-3]|ul|pre)/.test(trimmed) || standaloneCodeBlockRe.test(trimmed)) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, "<br/>")}</p>`;
    })
    .join("\n");

  // Restore code blocks first, then link tags so validated href attributes are
  // never rewritten by code block or closing-tag expansion.
  html = html.replace(
    new RegExp(`${codeBlockToken}(\\d+)@@`, "g"),
    (_, idx) => codeBlocks[Number(idx)]
  );
  html = html.replaceAll(linkCloseToken, "</a>");
  html = html.replace(
    new RegExp(`${linkOpenToken}(\\d+)@@`, "g"),
    (_, idx) => linkOpenTags[Number(idx)]
  );

  return html;
}
