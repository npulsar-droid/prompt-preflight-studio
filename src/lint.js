/**
 * Pure preflight lint & rough token estimator helpers.
 */

export function estimateTokens(text) {
  if (!text) return 0;
  // Rough hybrid heuristic for JP/EN mixed markdown text
  let weight = 0;
  for (const ch of text) {
    weight += ch.charCodeAt(0) > 127 ? 1.15 : 0.32;
  }
  return Math.ceil(weight);
}

export function lintMarkdown(text) {
  const issues = [];
  if (!text || !text.trim()) return issues;

  const lines = text.split("\n");
  let inFence = false;

  lines.forEach((line, index) => {
    const lineNo = index + 1;
    if (line.trim().startsWith("```")) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    const withoutInlineCode = line.replace(/`[^`]*`/g, "");

    if (withoutInlineCode.includes("$")) {
      issues.push({
        rule: "bare-dollar",
        severity: "warn",
        line: lineNo,
        message: `${lineNo}行目: インラインコード外に裸の "$" があります（数式誤レンダリング注意）。`,
      });
    }

    if (/\/Users\/[A-Za-z0-9._-]+|C:\\Users\\[A-Za-z0-9._-]+/.test(line)) {
      issues.push({
        rule: "local-path",
        severity: "error",
        line: lineNo,
        message: `${lineNo}行目: ローカルのユーザーパスが含まれています（公開前に削除してください）。`,
      });
    }

    if (/\b(TODO|FIXME|TBD)\b/.test(line)) {
      issues.push({
        rule: "unresolved-todo",
        severity: "warn",
        line: lineNo,
        message: `${lineNo}行目: 未解決の TODO / FIXME / TBD が残っています。`,
      });
    }

    if (line.includes("<!--")) {
      issues.push({
        rule: "html-comment",
        severity: "warn",
        line: lineNo,
        message: `${lineNo}行目: 下書き用の HTML コメントが残っています。`,
      });
    }

    if (line.length > 260) {
      issues.push({
        rule: "long-paragraph",
        severity: "warn",
        line: lineNo,
        message: `${lineNo}行目: 1行が長すぎます（${line.length}文字）。改行して読みやすくしましょう。`,
      });
    }
  });

  if (inFence) {
    issues.push({
      rule: "unclosed-fence",
      severity: "error",
      line: lines.length,
      message: "コードブロック（```）が閉じられていません。",
    });
  }

  return issues;
}
