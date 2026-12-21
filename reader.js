(() => {
  "use strict";
  const root = document.documentElement;
  // Old links sent before the archive moved still point to the site root.
  if (/(?:\/|\/index\.html)$/.test(location.pathname) &&
      (["tag","month","q","n"].some(k => new URLSearchParams(location.search).has(k))
        || ["#saved","#all"].includes(location.hash))) {
    location.replace("archive.html" + location.search + location.hash);
    return;
  }
  const one = (selector) => document.querySelector(selector);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const storage = {
    get(key) { try { return localStorage.getItem("podcast." + key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem("podcast." + key, value); return true; } catch { return false; } }
  };
  const theme = storage.get("theme");
  root.dataset.theme = theme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  let saved = new Set();
  const readSaved = () => {
    try { saved = new Set(JSON.parse(storage.get("saved") || "[]")); } catch { saved = new Set(); }
  };
  let timer;
  function toast(message) {
    const box = one(".toast");
    box.textContent = message;
    box.classList.add("on");
    clearTimeout(timer);
    timer = setTimeout(() => box.classList.remove("on"), 2100);
  }
  function paintSaved() {
    for (const button of all("[data-save]")) {
      const on = saved.has(button.dataset.save);
      button.setAttribute("aria-pressed", String(on));
      button.title = on ? "取消收藏" : "收藏本期";
      button.setAttribute("aria-label", button.title);
    }
  }
  let refresh = () => {};
  function initArchive() {
    const search = one("#q"), month = one("#month"), topic = one("#topic");
    const more = one("#more"), empty = one("#empty"), collection = one("#collection");
    const params = new URLSearchParams(location.search);
    const norm = text => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
    const records = all(".entries .note").map(el => {
      const link = el.querySelector(".open-note");
      const summary = el.querySelector(".highlights p");
      const excerpts = [...el.querySelectorAll("[data-topic]")].map(node => ({
        node, topic: node.dataset.topic, text: norm(node.textContent)
      }));
      return {el, link, url: link.getAttribute("href"), summary, excerpts,
              meta: norm(el.dataset.meta), overview: norm(summary.textContent)};
    });
    const pageSize = 18;
    let count = Math.max(pageSize, Number(params.get("n")) || 0);
    let starred = location.hash === "#saved";
    search.value = params.get("q") || "";
    month.value = params.get("month") || "";
    if (month.selectedIndex < 0) month.selectedIndex = 0;
    topic.value = params.get("tag") || "";
    if (topic.selectedIndex < 0) {
      if (!search.value) search.value = params.get("tag") || "";
      topic.selectedIndex = 0;
    }

    function render() {
      const words = search.value.trim().split(/\s+/).filter(Boolean).map(norm);
      one(".heading h1").textContent = starred ? "我的收藏" : "全部节目";
      collection.href = starred ? "#all" : "#saved";
      collection.querySelector("span").textContent = starred ? "全部" : "收藏";
      let total = 0;
      for (const {el, link, url, summary, excerpts, meta, overview} of records) {
        const selected = topic.value && excerpts.find(row => row.topic === topic.value);
        const relevant = selected ? [selected] : excerpts;
        const matches = (!starred || saved.has(el.dataset.eid))
          && (!month.value || month.value === el.dataset.month)
          && (!topic.value || selected)
          && words.every(word => (word === "小宇宙" || word === "网易云")
            ? el.dataset.platform === word
            : meta.includes(word) || (!selected && overview.includes(word))
            || relevant.some(row => row.text.includes(word)));
        el.hidden = !matches || total >= count;
        if (matches) total++;
        if (el.hidden) continue;
        // Keep each search result informative without turning the list into the full article.
        const hit = selected || excerpts.find(row => words.some(word =>
          !meta.includes(word) && !overview.includes(word) && row.text.includes(word)));
        for (const row of excerpts) row.node.hidden = row !== hit;
        summary.hidden = Boolean(hit);
        link.setAttribute("href", url + (hit ? hit.node.dataset.anchor : ""));
      }
      one("#count").textContent = total + " 期";
      more.hidden = total <= count;
      empty.hidden = total > 0;
      const hasSaved = records.some(({el}) => saved.has(el.dataset.eid));
      one("#empty p").textContent = starred && !hasSaved ? "还没有收藏" : "没有符合条件的节目";
      const url = new URL(location.href);
      const filters = {q: search.value, tag: topic.value, month: month.value, n: count > pageSize ? count : ""};
      for (const [key, value] of Object.entries(filters)) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      url.hash = starred ? "saved" : "";
      if (url.href !== location.href) {
        try { history.replaceState(null, "", url); } catch { /* file: previews */ }
      }
    }
    function filter() {
      count = pageSize;
      render();
      window.scrollTo(0, 0);
    }
    function reset(savedOnly) {
      starred = savedOnly;
      month.value = search.value = topic.value = "";
      filter();
    }
    collection.onclick = event => { event.preventDefault(); reset(!starred); };
    one("#empty button").onclick = () => reset(false);
    search.oninput = filter;
    month.onchange = topic.onchange = filter;
    more.onclick = () => { count += pageSize; render(); };
    refresh = render;
  }
  function initArticle() {
    const story = one(".story");
    const sizes = ["", "18px", "20px", "15px"];
    let index = Math.max(0, sizes.indexOf(storage.get("size")));
    story.style.setProperty("--size", sizes[index]);
    one("#type").onclick = () => {
      index = (index + 1) % sizes.length;
      story.style.setProperty("--size", sizes[index]);
      storage.set("size", sizes[index]);
      toast("正文字号 · " + (sizes[index] || "默认"));
      track();
    };
    one("#copy").onclick = async () => {
      const url = location.href.split("#")[0];
      try {
        await navigator.clipboard.writeText(url);
        toast("本期链接已复制");
      } catch {
        window.prompt("复制本期链接", url);
      }
    };
    const bar = one("#progress");
    function track() {
      const height = Math.max(1, root.scrollHeight - window.innerHeight);
      const ratio = Math.max(0, Math.min(1, window.scrollY / height));
      bar.style.transform = "scaleX(" + ratio + ")";
    }
    window.addEventListener("scroll", track, {passive: true});
    window.addEventListener("resize", track);
    track();
  }
  document.addEventListener("DOMContentLoaded", () => {
    readSaved();
    const trigger = one("#theme");
    trigger.onclick = () => {
      root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
      storage.set("theme", root.dataset.theme);
    };
    for (const btn of all("[data-save]")) {
      btn.onclick = () => {
        const id = btn.dataset.save;
        if (saved.has(id)) saved.delete(id);
        else saved.add(id);
        const persisted = storage.set("saved", JSON.stringify([...saved]));
        toast(!persisted ? "当前浏览器无法保存收藏" : saved.has(id) ? "已加入我的收藏" : "已取消收藏");
        paintSaved();
        refresh();
      };
    }
    function update() { readSaved(); paintSaved(); refresh(); }
    paintSaved();
    const focusSearch = location.hash === "#q";
    if (one(".archive")) initArchive();
    else if (one(".story")) initArticle();
    root.classList.add("enhanced");
    if (one(".archive")) {
      refresh();
      if (focusSearch) one("#q").focus({preventScroll:true});
    }
    window.addEventListener("storage", update);
    window.addEventListener("pageshow", e => { if (e.persisted) update(); });
  });
})();
