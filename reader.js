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
    const search = one("#q"), month = one("#month"), more = one("#more");
    const selector = one("#topic"), empty = one("#empty");
    const params = new URLSearchParams(location.search);
    const norm = text => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
    const records = all(".entry").map(el => {
      const topics = new Map();
      for (const line of el.querySelectorAll("[data-topic]")) {
        const topic = line.dataset.topic;
        topics.set(topic, (topics.get(topic) || "") + norm(line.textContent));
      }
      return {
        el, topics, text: norm(el.dataset.search), meta: norm(el.dataset.meta),
        views: [...el.querySelectorAll(".opinions .line")],
        moves: [...el.querySelectorAll(".moves .line")],
        expand: el.querySelector(".expand")
      };
    });
    const pageSize = 18;
    let count = Math.max(pageSize, Number(params.get("n")) || 0);
    search.value = params.get("q") || "";
    month.value = params.get("month") || "";
    if (month.selectedIndex < 0) month.selectedIndex = 0;
    selector.value = params.get("tag") || "";
    if (selector.selectedIndex < 0) {
      if (!search.value) search.value = params.get("tag") || "";
      selector.selectedIndex = 0;
    }
    let collection = location.hash === "#saved" ? "saved" : "all";

    function display(record, words) {
      const {el, views, moves, expand} = record;
      const topic = selector.value;
      const opened = expand.getAttribute("aria-expanded") === "true";
      let extra = 0;
      for (const lines of [views, moves]) {
        let shown = 0;
        for (const line of lines) {
          const match = !topic || line.dataset.topic === topic;
          const relevant = words.length && words.some(w => norm(line.textContent).includes(w));
          const fold = match && !topic && !relevant && ++shown > 2;
          if (fold) extra++;
          line.hidden = !match || (fold && !opened);
          for (const note of line.querySelectorAll(".evidence")) note.hidden = !topic && !relevant;
        }
      }
      el.classList.toggle("no-views", views.every(line => line.hidden));
      el.classList.toggle("no-moves", moves.every(line => line.hidden));
      expand.hidden = extra === 0;
      expand.textContent = opened ? "收起" : "展开其余 " + extra + " 条";
    }
    function keywords() {
      return search.value.trim().split(/\s+/).filter(Boolean).map(norm);
    }
    for (const record of records) {
      record.expand.onclick = () => {
        record.expand.setAttribute("aria-expanded", String(record.expand.getAttribute("aria-expanded") !== "true"));
        display(record, keywords());
      };
    }
    function render() {
      const words = keywords(), topic = selector.value;
      const starred = collection === "saved";
      for (const nav of all("[data-view]")) {
        if (nav.dataset.view === collection) nav.setAttribute("aria-current", "page");
        else nav.removeAttribute("aria-current");
      }
      let common = false;
      for (const btn of all("[data-filter]")) {
        const selected = btn.dataset.filter === topic;
        btn.setAttribute("aria-pressed", String(selected));
        if (selected) {
          common = true;
          const strip = btn.parentElement;
          const inner = btn.getBoundingClientRect(), outer = strip.getBoundingClientRect();
          if (inner.left < outer.left || inner.right > outer.right) {
            strip.scrollLeft += inner.left - outer.left - 8;
          }
        }
      }
      one(".pick span").textContent = common ? "更多主题" : topic;
      one(".pick").classList.toggle("active", !common);
      let total = 0;
      for (const record of records) {
        const {el, topics, text, meta} = record;
        const match = (!starred || saved.has(el.dataset.eid))
          && (!topic || topics.has(topic))
          && (!month.value || el.dataset.month === month.value)
          && words.every(w => topic ? meta.includes(w) || topics.get(topic).includes(w) : text.includes(w));
        el.hidden = !match || total >= count;
        if (match) total++;
        if (!el.hidden) display(record, words);
      }
      one("#count").textContent = total + " 期";
      more.hidden = total <= count;
      empty.hidden = total > 0;
      const noneSaved = starred && saved.size === 0;
      one("#empty h3").textContent = noneSaved ? "还没有收藏" : "没有符合条件的记录";
      one("#empty p").textContent = noneSaved ? "收藏保存在当前浏览器里。" : "试试其他关键词、月份或主题。";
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
    function filter() {
      count = pageSize;
      render();
      if (window.scrollY > one(".tools").offsetTop) window.scrollTo(0, 0);
    }
    function reset(view) {
      collection = view;
      month.value = search.value = selector.value = "";
      filter();
      window.scrollTo(0, 0);
    }
    for (const nav of all("[data-view]")) {
      nav.onclick = (event) => { event.preventDefault(); reset(nav.dataset.view); };
    }
    function pick(topic) {
      selector.value = selector.value === topic ? "" : topic;
      filter();
    }
    for (const btn of all("[data-filter]")) btn.onclick = () => pick(btn.dataset.filter);
    for (const link of all(".entry .topic")) {
      link.onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        pick(link.textContent);
      };
    }
    search.oninput = filter;
    month.onchange = selector.onchange = filter;
    more.onclick = () => { count += pageSize; render(); };
    one("#empty button").onclick = () => reset("all");
    window.addEventListener("hashchange", () => reset(location.hash === "#saved" ? "saved" : "all"));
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
    function reveal() {
      const target = document.getElementById(location.hash.slice(1));
      if (!target) return;
      const group = target.closest("details");
      if (group) group.open = true;
      const reasons = target.matches(".view") && target.querySelector("details");
      if (reasons) reasons.open = true;
      target.scrollIntoView({block:"start"});
    }
    window.addEventListener("hashchange", reveal);
    document.addEventListener("toggle", track, true);
    reveal();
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
