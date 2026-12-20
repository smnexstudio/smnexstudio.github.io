(function () {
  const rootMeta = document.querySelector('meta[name="docs-root"]');
  const ROOT = rootMeta ? rootMeta.getAttribute("content") || "." : ".";

  function resolveUrl(relPath) {
    if (ROOT === "." || ROOT === "") return relPath;
    return ROOT.replace(/\/$/, "") + "/" + relPath.replace(/^\//, "");
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  /* 2. Sidebar Collapsible Groups & Mobile Drawer */
  document.addEventListener("click", function (e) {
    const groupBtn = e.target.closest(".nav-group-btn");
    if (groupBtn) {
      const group = groupBtn.closest(".nav-group");
      const open = group.getAttribute("data-open") === "true";
      group.setAttribute("data-open", open ? "false" : "true");
      groupBtn.setAttribute("aria-expanded", open ? "false" : "true");
      return;
    }
    const menuBtn = e.target.closest("#menu-toggle");
    const sidebar = document.getElementById("docs-sidebar");
    if (menuBtn && sidebar) {
      const open = sidebar.getAttribute("data-open") === "true";
      sidebar.setAttribute("data-open", open ? "false" : "true");
      menuBtn.setAttribute("aria-expanded", open ? "false" : "true");
      return;
    }
    if (sidebar && sidebar.getAttribute("data-open") === "true" && !e.target.closest("#docs-sidebar")) {
      sidebar.setAttribute("data-open", "false");
    }
  });

  /* 3. Copy Buttons & Lightweight Pie-Inspired Syntax Highlighting */
  function highlightCode(text, lang) {
    const isJson = lang === "json";
    const lines = text.split("\n");
    return lines.map(function (line) {
      if (!isJson && /^\s*#/.test(line)) {
        return '<span class="tok-comment">' + escapeHtml(line) + "</span>";
      }
      if (isJson) {
        return escapeHtml(line)
          .replace(/(&quot;[^&]*?&quot;)(\s*:)/g, '<span class="tok-key">$1</span>$2')
          .replace(/(:\s*)(&quot;[^&]*?&quot;)/g, '$1<span class="tok-string">$2</span>')
          .replace(/\b(true|false|null)\b/g, '<span class="tok-keyword">$1</span>')
          .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
      }
      return escapeHtml(line)
        .replace(/(&quot;[^&]*?&quot;)/g, '<span class="tok-string">$1</span>')
        .replace(/(\s--?[a-zA-Z0-9-]+)/g, '<span class="tok-flag">$1</span>')
        .replace(/\b(ntscli-task|claude|pnpm|if|elseif|else|foreach|for|in|do|done|exit)\b/g, '<span class="tok-keyword">$1</span>');
    }).join("\n");
  }

  document.querySelectorAll(".code-block").forEach(function (block) {
    const langEl = block.querySelector(".code-header span");
    const codeEl = block.querySelector("pre code");
    if (!codeEl) return;
    const raw = codeEl.textContent || "";
    codeEl.setAttribute("data-raw", raw);
    const lang = langEl ? langEl.textContent.trim().toLowerCase() : "";
    if (lang !== "markdown" && lang !== "text") {
      codeEl.innerHTML = highlightCode(raw, lang);
    }
  });

  document.addEventListener("click", function (e) {
    const btn = e.target.closest(".copy-btn");
    if (!btn) return;
    const block = btn.closest(".code-block");
    const code = block ? block.querySelector("pre code") : null;
    if (!code) return;
    const text = code.getAttribute("data-raw") || code.textContent || "";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        const orig = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = orig; }, 1500);
      });
    }
  });

  /* 4. Table of Contents */
  const tocList = document.getElementById("toc-list");
  const article = document.querySelector(".docs-main article");
  if (tocList && article) {
    const headings = Array.from(article.querySelectorAll("h2, h3"));
    if (headings.length === 0) {
      const tocAside = document.querySelector(".docs-toc");
      if (tocAside) tocAside.style.display = "none";
    } else {
      headings.forEach(function (h, idx) {
        if (!h.id) {
          h.id = h.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || ("sec-" + idx);
        }
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = "#" + h.id;
        a.textContent = h.textContent;
        if (h.tagName === "H3") a.className = "toc-h3";
        li.appendChild(a);
        tocList.appendChild(li);
      });

      const tocLinks = Array.from(tocList.querySelectorAll("a"));
      function updateToc() {
        let current = headings[0];
        for (let i = 0; i < headings.length; i++) {
          if (headings[i].getBoundingClientRect().top <= 110) current = headings[i];
        }
        tocLinks.forEach(function (a) {
          a.classList.toggle("active", a.getAttribute("href") === "#" + current.id);
        });
      }
      window.addEventListener("scroll", updateToc, { passive: true });
      updateToc();
    }
  }

  /* 5. Client-Side Search */
  const modal = document.getElementById("search-modal");
  const input = document.getElementById("search-input");
  const resultsEl = document.getElementById("search-results");
  let selectedIdx = -1;

  function openSearch() {
    if (!modal || !input) return;
    modal.setAttribute("data-open", "true");
    input.value = "";
    renderResults("");
    setTimeout(function () { input.focus(); }, 20);
  }
  function closeSearch() {
    if (!modal) return;
    modal.setAttribute("data-open", "false");
    selectedIdx = -1;
  }

  function excerpt(text, q) {
    if (!text) return "";
    const lower = text.toLowerCase();
    const pos = q ? lower.indexOf(q.toLowerCase()) : 0;
    const start = pos > 40 ? pos - 40 : 0;
    const slice = text.slice(start, start + 140).trim();
    return (start > 0 ? "…" : "") + slice + (start + 140 < text.length ? "…" : "");
  }

  function renderResults(rawQuery) {
    if (!resultsEl) return;
    const q = rawQuery.trim().toLowerCase();
    const index = window.NTS_DOCS_INDEX || [];
    const matches = [];

    for (let i = 0; i < index.length; i++) {
      const item = index[i];
      if (!q) {
        if (item.featured) matches.push({ item: item, score: 1 });
        continue;
      }
      const title = (item.title || "").toLowerCase();
      const cat = (item.category || "").toLowerCase();
      const headings = (item.headings || "").toLowerCase();
      const keywords = (item.keywords || "").toLowerCase();
      const body = (item.body || "").toLowerCase();

      let score = 0;
      if (title.includes(q)) score += 10;
      if (keywords.includes(q)) score += 7;
      if (headings.includes(q)) score += 5;
      if (cat.includes(q)) score += 3;
      if (body.includes(q)) score += 2;
      if (score > 0) matches.push({ item: item, score: score });
    }

    matches.sort(function (a, b) { return b.score - a.score; });
    const top = matches.slice(0, 12);
    selectedIdx = top.length > 0 ? 0 : -1;

    if (top.length === 0) {
      resultsEl.innerHTML = '<div class="search-empty">No matching documentation pages found.</div>';
      return;
    }

    resultsEl.innerHTML = top.map(function (m, idx) {
      const it = m.item;
      const href = resolveUrl(it.url);
      const ex = excerpt(it.body || it.headings || "", q);
      return (
        '<a class="search-item" href="' + escapeHtml(href) + '" role="option" aria-selected="' + (idx === 0 ? "true" : "false") + '">' +
        '<div class="search-item-title">' + escapeHtml(it.title) + '<span class="search-item-cat">' + escapeHtml(it.category) + '</span></div>' +
        '<div class="search-item-excerpt">' + escapeHtml(ex) + '</div>' +
        '</a>'
      );
    }).join("");
  }

  if (input) {
    input.addEventListener("input", function () { renderResults(input.value); });
    input.addEventListener("keydown", function (e) {
      const items = resultsEl ? Array.from(resultsEl.querySelectorAll(".search-item")) : [];
      if (e.key === "ArrowDown" && items.length) {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % items.length;
      } else if (e.key === "ArrowUp" && items.length) {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + items.length) % items.length;
      } else if (e.key === "Enter" && selectedIdx >= 0 && items[selectedIdx]) {
        e.preventDefault();
        items[selectedIdx].click();
        return;
      } else {
        return;
      }
      items.forEach(function (el, idx) { el.setAttribute("aria-selected", idx === selectedIdx ? "true" : "false"); });
      if (items[selectedIdx]) items[selectedIdx].scrollIntoView({ block: "nearest" });
    });
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest("#search-trigger")) { openSearch(); return; }
    if (modal && e.target === modal) closeSearch();
  });

  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearch();
    } else if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "")) {
      e.preventDefault();
      openSearch();
    } else if (e.key === "Escape") {
      closeSearch();
    }
  });

  // Screenshots: open a click on one in a viewer over the page, with a close
  // button; Esc or a click outside the picture closes it too. Ctrl/Cmd-click
  // still opens the image itself in a new tab.
  var viewer = null;
  function openViewer(link) {
    var img = link.querySelector("img");
    if (!img) return false;
    if (!viewer) {
      viewer = document.createElement("dialog");
      viewer.className = "shot-viewer";
      viewer.setAttribute("aria-label", "Screenshot");
      viewer.innerHTML =
        "<button type=\"button\" class=\"shot-viewer-close\" aria-label=\"Close\">" +
        "<svg viewBox=\"0 0 24 24\" width=\"20\" height=\"20\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" aria-hidden=\"true\"><path d=\"M6 6l12 12M18 6 6 18\"/></svg>" +
        "</button><figure><img alt=\"\"><figcaption></figcaption></figure>";
      document.body.appendChild(viewer);
      viewer.addEventListener("click", function (e) {
        if (e.target === viewer || e.target.closest(".shot-viewer-close")) viewer.close();
      });
      viewer.addEventListener("close", function () {
        document.documentElement.classList.remove("viewer-open");
      });
    }
    var big = viewer.querySelector("img");
    big.src = link.getAttribute("href");
    big.alt = img.alt;
    var cap = link.closest("figure") && link.closest("figure").querySelector("figcaption");
    viewer.querySelector("figcaption").textContent = cap ? cap.textContent : "";
    document.documentElement.classList.add("viewer-open");
    viewer.showModal();
    viewer.querySelector(".shot-viewer-close").focus();
    return true;
  }
  document.addEventListener("click", function (e) {
    var link = e.target.closest(".shot a");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    if (typeof HTMLDialogElement === "undefined") return;
    if (openViewer(link)) e.preventDefault();
  });
})();
