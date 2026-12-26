import { renderMarkdown } from "./markdown.js";
import { estimateTokens, lintMarkdown } from "./lint.js";

const STORAGE_KEY = "pps_custom_presets_v1";

const DEFAULT_PRESETS = [
  {
    id: "qiita-tech",
    title: "Qiita 技術記事チェック",
    tag: "Publishing · JP",
    content: `# サンプル技術記事\n\n## 概要\n**Prompt Preflight Studio** で公開前チェックを試してみましょう。\n\n- 裸のドル記号や TODO の消し忘れチェック\n- ローカルパス混入の早期検知\n- トークン数のざっくり見積もり\n\n詳しくは [公式サイト](https://example.com) を参照してください。\n\n\`\`\`js\nconsole.log("Hello, Preflight!");\n\`\`\``,
  },
  {
    id: "agent-prompt",
    title: "AI エージェント実装指示",
    tag: "Prompt · Workflow",
    content: `# タスク指示\n\n## ゴール\n- 最小差分でバグを修正する\n- ユニットテストを追加してグリーンにする\n\n## 制約\n- 既存の公開APIを壊さない\n- 外部依存を追加しない`,
  },
  {
    id: "lint-demo",
    title: "警告テスト用サンプル",
    tag: "QA · Edge Cases",
    content: `# 警告デモ\n\nこの行には TODO が残っています。\n価格は $100 と $200 です。\n<!-- 下書きコメント -->\n/Users/demo/secret/notes.md`,
  },
];

function isValidPreset(entry) {
  return (
    entry !== null &&
    typeof entry === "object" &&
    typeof entry.id === "string" &&
    typeof entry.title === "string" &&
    typeof entry.tag === "string" &&
    typeof entry.content === "string"
  );
}

export function loadCustomPresets(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPreset);
  } catch {
    return [];
  }
}

export function renderPresetList(
  container,
  presets,
  query = "",
  onSelect = () => {},
  doc = document
) {
  const q = query.trim().toLowerCase();
  const filtered = presets.filter(
    (p) => p.title.toLowerCase().includes(q) || p.tag.toLowerCase().includes(q)
  );

  const items = filtered.map((p) => {
    const item = doc.createElement("div");
    item.className = "preset-item";
    item.dataset.id = String(p.id);

    const titleEl = doc.createElement("div");
    titleEl.className = "preset-title";
    titleEl.textContent = p.title;

    const tagEl = doc.createElement("div");
    tagEl.className = "preset-tag";
    tagEl.textContent = p.tag;

    item.appendChild(titleEl);
    item.appendChild(tagEl);
    item.addEventListener("click", () => onSelect(p));
    return item;
  });

  container.replaceChildren(...items);
}

function initApp() {
  const editor = document.getElementById("editor");
  const preview = document.getElementById("preview");
  const lintPanel = document.getElementById("lintPanel");
  const presetList = document.getElementById("presetList");
  const presetFilter = document.getElementById("presetFilter");
  const charCount = document.getElementById("charCount");
  const tokenCount = document.getElementById("tokenCount");
  const issueCount = document.getElementById("issueCount");
  const tabPreview = document.getElementById("tabPreview");
  const tabLint = document.getElementById("tabLint");
  const toast = document.getElementById("toast");

  let allPresets = [...DEFAULT_PRESETS, ...loadCustomPresets()];

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.remove("hidden");
    setTimeout(() => toast.classList.add("hidden"), 1800);
  }

  function renderPresets(query = "") {
    renderPresetList(presetList, allPresets, query, (target) => {
      editor.value = target.content;
      updateAll();
      showToast(`"${target.title}" を読み込みました`);
    });
  }

  function updateAll() {
    const text = editor.value;
    preview.innerHTML = renderMarkdown(text);

    const issues = lintMarkdown(text);
    charCount.textContent = `${text.length} chars`;
    tokenCount.textContent = `~${estimateTokens(text)} tokens`;
    issueCount.textContent = `${issues.length} warnings`;

    if (issues.length === 0) {
      lintPanel.innerHTML = `
      <div class="lint-card ok">
        <div class="lint-rule">All Clear</div>
        <div class="lint-msg">公開前チェックで警告は見つかりませんでした。</div>
      </div>`;
    } else {
      lintPanel.innerHTML = issues
        .map(
          (item) => `
        <div class="lint-card ${item.severity}">
          <div class="lint-rule">[${item.rule}]</div>
          <div class="lint-msg">${item.message}</div>
        </div>`
        )
        .join("");
    }
  }

  // Synchronous un-debounced input handler (v0.1 MVP)
  editor.addEventListener("input", updateAll);
  presetFilter.addEventListener("input", (e) => renderPresets(e.target.value));

  tabPreview.addEventListener("click", () => {
    tabPreview.classList.add("active");
    tabLint.classList.remove("active");
    preview.classList.remove("hidden");
    lintPanel.classList.add("hidden");
  });

  tabLint.addEventListener("click", () => {
    tabLint.classList.add("active");
    tabPreview.classList.remove("active");
    lintPanel.classList.remove("hidden");
    preview.classList.add("hidden");
  });

  document.getElementById("insertHeadingBtn").addEventListener("click", () => {
    editor.value += "\n## 新しい見出し\n";
    updateAll();
  });

  document.getElementById("insertCodeBtn").addEventListener("click", () => {
    editor.value += "\n```js\n// code here\n```\n";
    updateAll();
  });

  document.getElementById("copyBtn").addEventListener("click", () => {
    navigator.clipboard.writeText(editor.value);
    showToast("クリップボードにコピーしました");
  });

  document.getElementById("clearBtn").addEventListener("click", () => {
    editor.value = "";
    updateAll();
  });

  document.getElementById("savePresetBtn").addEventListener("click", () => {
    const title = prompt("プリセット名を入力してください:");
    if (!title) return;
    const custom = loadCustomPresets();
    const entry = {
      id: `custom-${Date.now()}`,
      title,
      tag: "Custom",
      content: editor.value,
    };
    custom.push(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
    allPresets = [...DEFAULT_PRESETS, ...custom];
    renderPresets(presetFilter.value);
    showToast("プリセットを保存しました");
  });

  // Boot with first preset
  editor.value = DEFAULT_PRESETS[0].content;
  renderPresets();
  updateAll();
}

if (typeof document !== "undefined") {
  initApp();
}
