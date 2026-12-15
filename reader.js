(() => {
  "use strict";
  const root = document.documentElement;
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
    const search = one("#q"), month = one("#month"), more = one("#more");
    const feature = one(".feature"), empty = one("#empty"), tag = one("#tag");
    const items = all(".entry");
    const params = new URLSearchParams(location.search);
    const norm = text => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
    const records = items.map(el => ({
      el, tags: JSON.parse(el.dataset.tags), text: norm(el.dataset.search)
    }));
    const pageSize = 12;
    let count = Math.max(pageSize, Number(params.get("n")) || 0);
    let topic = params.get("tag") || "";
    search.value = params.get("q") || "";
    month.value = params.get("month") || "";
    if (month.selectedIndex < 0) month.selectedIndex = 0;
    let collection = location.hash === "#saved" ? "saved" : "all";
    function render() {
      const query = norm(search.value);
      const starred = collection === "saved";
      const filtering = !!(query || month.value || topic || starred);
      if (feature) feature.hidden = filtering;
      for (const nav of all("[data-view]")) {
        if (nav.dataset.view === collection) nav.setAttribute("aria-current", "page");
        else nav.removeAttribute("aria-current");
      }
      tag.hidden = !topic;
      one("#tag span").textContent = topic;
      let total = 0;
      records.forEach(({el, tags, text}, index) => {
        const match = (filtering || index !== 0)
          && (!starred || saved.has(el.dataset.eid))
          && (!topic || tags.includes(topic))
          && (!month.value || el.dataset.month === month.value)
          && (!query || text.includes(query));
        el.hidden = !match || total >= count;
        if (match) total++;
      });
      one("#collection").textContent = starred ? "我的收藏" : query ? "搜索结果" : filtering ? "节目筛选" : "往期节目";
      one("#count").textContent = total + " 期";
      more.hidden = total <= count;
      empty.hidden = total > 0 || (!filtering && !!feature);
      const noneSaved = starred && saved.size === 0;
      one("#empty h3").textContent = noneSaved ? "还没有收藏" : "没有找到相关节目";
      one("#empty p").textContent = noneSaved ? "点节目旁的书签，就能在这个浏览器里找回来。" : "换个关键词，或清除筛选后再试。";
      const url = new URL(location.href);
      for (const [key, value] of Object.entries({q: search.value, tag: topic, month: month.value, n: count > pageSize ? count : ""})) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      url.hash = starred ? "saved" : "";
      if (url.href !== location.href) {
        try { history.replaceState(null, "", url); } catch { /* Local files may have an opaque origin. */ }
      }
    }
    function reset(view) {
      collection = view;
      month.value = search.value = topic = "";
      count = pageSize;
      render();
      window.scrollTo(0, 0);
    }
    for (const nav of all("[data-view]")) {
      nav.onclick = (event) => { event.preventDefault(); reset(nav.dataset.view); };
    }
    function filter() {
      count = pageSize;
      render();
      // Keep the controls visible when switching between the feature and results.
      const y = one(".archive").getBoundingClientRect().top;
      if (y < one(".mast").offsetHeight || (feature && feature.hidden)) window.scrollTo(0, 0);
    }
    search.oninput = filter;
    month.onchange = filter;
    more.onclick = () => { count += pageSize; render(); };
    tag.onclick = () => { topic = ""; filter(); };
    one("#empty button").onclick = () => reset("all");
    window.addEventListener("hashchange", () => reset(location.hash === "#saved" ? "saved" : "all"));
    refresh = render;
    render();
  }
  function initArticle() {
    const story = one(".story");
    const sizes = ["", "20px", "23px", "16px"];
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
    const nav = all(".contents a");
    const sections = all(".body section");
    const bar = one("#progress");
    const toc = one(".mobile-toc");
    for (const link of all(".mobile-toc a")) {
      link.onclick = () => { toc.open = false; };
    }
    function track() {
      const height = Math.max(1, root.scrollHeight - window.innerHeight);
      const ratio = Math.max(0, Math.min(1, window.scrollY / height));
      bar.style.transform = "scaleX(" + ratio + ")";
      let active = 0;
      sections.forEach((section, i) => {
        if (section.getBoundingClientRect().top < 130 || ratio >= 0.995) active = i;
      });
      nav.forEach((link, i) => {
        if (i === active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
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
    if (one(".archive")) initArchive();
    else initArticle();
    root.classList.add("enhanced");
    window.addEventListener("storage", update);
    window.addEventListener("pageshow", e => { if (e.persisted) update(); });
  });
})();
