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

  const codeBlocks = [];
  let html = source.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code class="lang-${lang}">${code}</code></pre>`);
    return `@@CODEBLOCK_${idx}@@`;
  });

  // Hold URL attributes apart from text until inline formatting is complete.
  const linkUrls = [];
  let linkToken = "@@LINK_URL_";
  while (source.includes(linkToken)) linkToken += "_";
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const safeUrl = sanitizeLinkUrl(url);
    if (!safeUrl) return escapeHtml(label);

    const idx = linkUrls.push(escapeHtml(safeUrl)) - 1;
    return `<a href="${linkToken}${idx}@@" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });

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
  html = html
    .split(/\n{2,}/)
    .map((chunk) => {
      const trimmed = chunk.trim();
      if (!trimmed) return "";
      if (/^<(h[1-3]|ul|pre)/.test(trimmed) || /^@@CODEBLOCK_\d+@@$/.test(trimmed)) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, "<br/>")}</p>`;
    })
    .join("\n");

  // Restore code blocks
  html = html.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)]);

  // Restore destinations after formatting and code block expansion.
  html = html.replace(new RegExp(`${linkToken}(\\d+)@@`, "g"), (_, idx) => linkUrls[Number(idx)]);

  return html;
}
