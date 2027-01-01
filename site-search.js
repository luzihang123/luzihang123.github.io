// 顶栏全站搜索弹窗：首次打开时才加载 /search-index.json（英文站为 /en/search-index.json），并缓存在内存。
(() => {
  const dialog = document.querySelector('[data-site-search]');
  const trigger = document.querySelector('[data-search-open]');
  if (!dialog || !trigger || typeof dialog.showModal !== 'function') return;
  const en = document.documentElement.lang === 'en';
  const input = dialog.querySelector('[data-search-input]');
  const list = dialog.querySelector('[data-search-results]');
  const status = dialog.querySelector('[data-search-status]');
  const shareBtn = dialog.querySelector('[data-search-share]');
  const indexUrl = en ? '/en/search-index.json' : '/search-index.json';
  const msg = en
    ? {
        recent: 'Recently updated',
        loading: 'Loading search index…',
        failed: 'Could not load the search index. Please try again later.',
        none: (q) => 'No results for “' + q + '”. Try different keywords.',
        count: (n) => n + (n === 1 ? ' result' : ' results'),
        share: 'Copy link',
        copied: 'Copied',
      }
    : {
        recent: '最近更新',
        loading: '正在加载搜索索引…',
        failed: '搜索索引加载失败，请稍后再试。',
        none: (q) => '没有找到与「' + q + '」相关的内容，换个关键词试试。',
        count: (n) => '找到 ' + n + ' 条结果',
        share: '复制搜索链接',
        copied: '已复制',
      };
  let indexPromise = null;
  let items = [];
  let active = -1;
  let lastFocus = null;

  const escapeHtml = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const termsOf = (q) =>
    [...new Set(q.trim().toLowerCase().split(/\s+/).filter(Boolean))].sort(
      (a, b) => b.length - a.length,
    );
  const highlight = (text, terms) => {
    if (!terms.length) return escapeHtml(text);
    const re = new RegExp('(' + terms.map(escapeRegExp).join('|') + ')', 'gi');
    return String(text)
      .split(re)
      .map((part, i) => (i % 2 ? '<mark>' + escapeHtml(part) + '</mark>' : escapeHtml(part)))
      .join('');
  };
  const count = (hay, needle) => {
    let n = 0;
    let i = hay.indexOf(needle);
    while (i !== -1 && n < 20) {
      n++;
      i = hay.indexOf(needle, i + needle.length);
    }
    return n;
  };

  function loadIndex() {
    if (!indexPromise)
      indexPromise = fetch(indexUrl)
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json();
        })
        .then((data) =>
          (Array.isArray(data) ? data : []).map((d) => ({
            ...d,
            titleLower: String(d.title || '').toLowerCase(),
            textLower: String(d.text || '').toLowerCase(),
          })),
        )
        .catch((e) => {
          indexPromise = null;
          throw e;
        });
    return indexPromise;
  }

  function snippet(item, terms) {
    const text = String(item.text || '');
    const lead = en ? 150 : 90;
    if (!terms.length) return escapeHtml(text.slice(0, lead)) + (text.length > lead ? '…' : '');
    const lower = item.textLower;
    let at = -1;
    for (const t of terms) {
      const i = lower.indexOf(t);
      if (i !== -1 && (at === -1 || i < at)) at = i;
    }
    if (at === -1) return escapeHtml(text.slice(0, lead)) + (text.length > lead ? '…' : '');
    const before = en ? 50 : 28;
    const length = en ? 200 : 110;
    const start = Math.max(0, at - before);
    const end = Math.min(text.length, start + length);
    return (
      (start > 0 ? '…' : '') +
      highlight(text.slice(start, end), terms) +
      (end < text.length ? '…' : '')
    );
  }

  function search(data, terms) {
    const results = [];
    for (const item of data) {
      let score = 0;
      let ok = true;
      for (const t of terms) {
        const inTitle = item.titleLower.includes(t);
        const hits = count(item.textLower, t);
        if (!inTitle && !hits) {
          ok = false;
          break;
        }
        if (inTitle) score += 10 + (item.titleLower === t ? 5 : 0);
        score += Math.min(hits, 5);
      }
      if (ok) results.push({ item, score });
    }
    // 同分时保持索引原有的日期倒序。
    return results.sort((a, b) => b.score - a.score).map((r) => r.item);
  }

  // 结果链接附带 ?hl=关键词，打开文章后自动定位并高亮命中处。
  const withHighlight = (path) => {
    const q = input.value.trim();
    if (!q) return path;
    return path + (path.includes('?') ? '&' : '?') + 'hl=' + encodeURIComponent(q);
  };

  let shareTimer = null;
  function syncShare() {
    if (!shareBtn) return;
    shareBtn.hidden = !input.value.trim();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    dialog.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    ta.remove();
    return ok;
  }

  shareBtn?.addEventListener('click', async () => {
    const q = input.value.trim();
    if (!q) return;
    // 分享链接统一指向对应语言的首页：/?q=… 或 /en/?q=…
    const url = location.origin + (en ? '/en/' : '/') + '?q=' + encodeURIComponent(q);
    const ok = await copyText(url);
    shareBtn.textContent = ok ? msg.copied : url;
    shareBtn.classList.toggle('is-copied', ok);
    clearTimeout(shareTimer);
    shareTimer = setTimeout(() => {
      shareBtn.textContent = msg.share;
      shareBtn.classList.remove('is-copied');
    }, 1600);
    input.focus();
  });

  function render(data) {
    const terms = termsOf(input.value);
    syncShare();
    const found = terms.length ? search(data, terms) : data.slice(0, 6);
    items = found.slice(0, 30);
    active = items.length ? 0 : -1;
    status.textContent = terms.length ? (items.length ? msg.count(found.length) : '') : msg.recent;
    if (terms.length && !items.length) {
      list.innerHTML =
        '<li class="site-search-empty">' + escapeHtml(msg.none(input.value.trim())) + '</li>';
    } else {
      list.innerHTML = items
        .map(
          (item, i) =>
            '<li role="option" id="site-search-opt-' +
            i +
            '" aria-selected="' +
            (i === active) +
            '"><a href="' +
            escapeHtml(withHighlight(item.path)) +
            '" tabindex="-1"><span class="site-search-title">' +
            highlight(item.title || '', terms) +
            '</span><span class="site-search-meta">' +
            escapeHtml(
              [item.type, String(item.date || '').replaceAll('-', '.')].filter(Boolean).join(' · '),
            ) +
            '</span><span class="site-search-snippet">' +
            snippet(item, terms) +
            '</span></a></li>',
        )
        .join('');
    }
    syncActive(false);
  }

  function syncActive(scroll = true) {
    const options = list.querySelectorAll('[role=option]');
    options.forEach((el, i) => el.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', 'site-search-opt-' + active);
      if (scroll) options[active]?.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function update() {
    loadIndex()
      .then((data) => {
        if (dialog.open) render(data);
      })
      .catch(() => {
        status.textContent = '';
        list.innerHTML = '<li class="site-search-empty">' + escapeHtml(msg.failed) + '</li>';
      });
  }

  function open() {
    if (dialog.open) return;
    lastFocus = document.activeElement;
    dialog.showModal();
    document.documentElement.classList.add('site-search-open');
    trigger.setAttribute('aria-expanded', 'true');
    input.select();
    status.textContent = msg.loading;
    update();
  }
  function close() {
    if (dialog.open) dialog.close();
  }

  trigger.addEventListener('click', open);
  const removeParam = (name) => {
    const u = new URL(location.href);
    if (!u.searchParams.has(name)) return;
    u.searchParams.delete(name);
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  };

  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('site-search-open');
    // 关闭后移除 ?q=，避免刷新时反复弹出；其他参数与 hash 保留。
    removeParam('q');
    trigger.setAttribute('aria-expanded', 'false');
    const restore = () => {
      if (dialog.open) return;
      if (
        lastFocus &&
        lastFocus !== document.body &&
        lastFocus.isConnected &&
        typeof lastFocus.focus === 'function'
      )
        lastFocus.focus();
      else if (dialog.contains(document.activeElement)) document.activeElement.blur();
    };
    restore();
    // 浏览器会在 close 事件之后恢复先前焦点，下一帧再校正一次，避免焦点滞留在已关闭弹窗的输入框里。
    requestAnimationFrame(restore);
    setTimeout(restore, 0);
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.querySelector('[data-search-close]')?.addEventListener('click', close);
  input.addEventListener('input', update);
  list.addEventListener('mousemove', (e) => {
    const li = e.target.closest('[role=option]');
    if (!li) return;
    const i = [...list.querySelectorAll('[role=option]')].indexOf(li);
    if (i !== active) {
      active = i;
      syncActive(false);
    }
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      syncActive();
    } else if (e.key === 'Enter' && e.target === input) {
      const link = active >= 0 ? list.querySelector('#site-search-opt-' + active + ' a') : null;
      if (link) {
        e.preventDefault();
        location.href = link.getAttribute('href');
      }
    }
  });

  // 任意页面带非空 ?q= 时自动打开搜索弹窗并执行搜索。
  const sharedQuery = new URL(location.href).searchParams.get('q');
  if (sharedQuery && sharedQuery.trim()) {
    input.value = sharedQuery.trim();
    open();
  }

  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  for (const kbd of document.querySelectorAll('[data-search-kbd]'))
    kbd.textContent = isMac ? '⌘K' : 'Ctrl K';

  const editing = (el) =>
    !!el &&
    // 关闭后的弹窗输入框可能短暂保留焦点，这种焦点不算正在输入。
    !(el.closest && el.closest('dialog:not([open])')) &&
    (el.isContentEditable ||
      /^(input|textarea|select)$/i.test(el.tagName) ||
      el.getAttribute?.('role') === 'textbox');
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      dialog.open ? close() : open();
    } else if (
      e.key === '/' &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !dialog.open &&
      !editing(e.target)
    ) {
      e.preventDefault();
      open();
    }
  });
})();

// 文章定位高亮：URL 带非空 ?hl=关键词 时，在正文中高亮所有命中处并滚动到第一处，右下角显示定位条。
(() => {
  const raw = new URL(location.href).searchParams.get('hl');
  if (!raw || !raw.trim()) return;
  const en = document.documentElement.lang === 'en';
  const query = raw.trim();
  const terms = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (!terms.length) return;
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(terms.map(escapeRegExp).join('|'), 'gi');
  const root =
    document.querySelector('article') ||
    document.querySelector('.post-body') ||
    document.querySelector('main');
  if (!root) return;
  const skip =
    'script,style,noscript,textarea,input,select,mark,svg,header,nav,dialog,[data-site-search]';

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent || parent.closest(skip)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  const marks = [];
  for (const node of nodes) {
    const text = node.nodeValue;
    re.lastIndex = 0;
    if (!re.test(text)) continue;
    // 大小写转换若改变长度，位置会错位，跳过该节点以保证安全。
    const lower = text.toLowerCase();
    if (lower.length !== text.length) continue;
    const frag = document.createDocumentFragment();
    let last = 0;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(lower))) {
      if (!m[0].length) {
        re.lastIndex++;
        continue;
      }
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const mark = document.createElement('mark');
      mark.className = 'site-hl-mark';
      mark.textContent = text.slice(m.index, m.index + m[0].length);
      frag.appendChild(mark);
      marks.push(mark);
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  const t = en
    ? {
        label: (i, n) => 'Match ' + i + '/' + n,
        none: 'No matches on this page',
        prev: 'Previous match',
        next: 'Next match',
        copy: 'Copy link',
        copied: 'Copied',
        close: 'Clear highlights',
      }
    : {
        label: (i, n) => '定位 ' + i + '/' + n,
        none: '本页没有命中',
        prev: '上一处',
        next: '下一处',
        copy: '复制定位链接',
        copied: '已复制',
        close: '清除高亮',
      };

  const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  let current = -1;
  const bar = document.createElement('div');
  bar.className = 'site-hl-bar';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', en ? 'Search match navigation' : '搜索定位');
  const mkBtn = (cls, text, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    if (label) {
      b.setAttribute('aria-label', label);
      b.title = label;
    }
    return b;
  };
  const label = document.createElement('span');
  label.className = 'site-hl-count';
  label.setAttribute('aria-live', 'polite');
  const prev = mkBtn('site-hl-prev', '↑', t.prev);
  const next = mkBtn('site-hl-next', '↓', t.next);
  const copy = mkBtn('site-hl-copy', t.copy);
  const closeBtn = mkBtn('site-hl-close', '×', t.close);
  bar.append(label, prev, next, copy, closeBtn);
  document.body.appendChild(bar);

  const order = () => marks.filter(visible);
  const refresh = () => {
    const list = order();
    if (!marks.length || !list.length) {
      label.textContent = t.none;
      prev.disabled = next.disabled = true;
      return;
    }
    const idx = list.indexOf(marks[current]);
    label.textContent = t.label(idx >= 0 ? idx + 1 : 1, list.length);
    prev.disabled = next.disabled = list.length < 2;
  };

  const go = (index, smooth = true) => {
    const list = order();
    if (!list.length) {
      refresh();
      return;
    }
    const target = list[((index % list.length) + list.length) % list.length];
    for (const m of marks) m.classList.remove('is-current');
    target.classList.add('is-current');
    current = marks.indexOf(target);
    target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
    refresh();
  };
  const step = (delta) => {
    const list = order();
    const idx = list.indexOf(marks[current]);
    go((idx < 0 ? 0 : idx) + delta);
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));

  let copyTimer = null;
  copy.addEventListener('click', async () => {
    const u = new URL(location.href);
    u.searchParams.set('hl', query);
    const text = u.origin + u.pathname + u.search + u.hash;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {}
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {}
      ta.remove();
    }
    copy.textContent = ok ? t.copied : text;
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copy.textContent = t.copy), 1600);
  });

  closeBtn.addEventListener('click', () => {
    for (const m of marks) {
      const parent = m.parentNode;
      parent.replaceChild(document.createTextNode(m.textContent), m);
      parent.normalize();
    }
    marks.length = 0;
    bar.remove();
    const u = new URL(location.href);
    if (u.searchParams.has('hl')) {
      u.searchParams.delete('hl');
      history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  });

  // 日报筛选会隐藏部分段落，筛选变化后刷新计数。
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('button[data-filter]')) setTimeout(refresh, 0);
  });

  const start = () => go(0);
  if (document.readyState === 'complete') start();
  else addEventListener('load', start, { once: true });
  // 图片、音频等加载导致布局变化时，再校正一次位置（用户尚未手动滚动时）。
  let userMoved = false;
  const markMoved = () => (userMoved = true);
  addEventListener('wheel', markMoved, { passive: true, once: true });
  addEventListener('touchmove', markMoved, { passive: true, once: true });
  addEventListener('keydown', markMoved, { once: true });
  setTimeout(() => {
    const m = marks[current];
    if (!m || userMoved) return;
    const r = m.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight)
      m.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 900);
})();

// All static pages share this entry point. Load the single inbox renderer for
// the current page; Listen has its own existing dock and must not duplicate it.
(() => {
  function load(src, onload) {
    const script = document.createElement('script');
    script.src = src;
    if (onload) script.addEventListener('load', onload, {once:true});
    document.head.append(script);
  }
  if (document.querySelector('#daily-player #listen-inbox-open')) {
    const open = document.querySelector('#listen-inbox-open');
    if (open.firstChild?.nodeType === Node.TEXT_NODE) open.firstChild.nodeValue = document.documentElement.lang === 'en' ? 'Inbox ' : '资讯收件箱 ';
  } else {
    load('/listen-inbox.js?v=2', () => load('/global-inbox.js'));
  }
  if (document.querySelector('article[data-share-article][data-share-type$="-daily"]')) load('/digest-read-later.js?v=2');
})();

// Podcast daily pages share a queue across the existing summary and episode audio.
if (document.querySelector('article[data-share-type="podcast-daily"]')) {
  const script = document.createElement('script');
  script.src = '/podcast-queue.js?v=1';
  document.head.append(script);
}
