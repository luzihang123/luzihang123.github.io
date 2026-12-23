// 顶栏全站搜索弹窗：首次打开时才加载 /search-index.json（英文站为 /en/search-index.json），并缓存在内存。
(() => {
  const dialog = document.querySelector('[data-site-search]');
  const trigger = document.querySelector('[data-search-open]');
  if (!dialog || !trigger || typeof dialog.showModal !== 'function') return;
  const en = document.documentElement.lang === 'en';
  const input = dialog.querySelector('[data-search-input]');
  const list = dialog.querySelector('[data-search-results]');
  const status = dialog.querySelector('[data-search-status]');
  const indexUrl = en ? '/en/search-index.json' : '/search-index.json';
  const msg = en
    ? {
        recent: 'Recently updated',
        loading: 'Loading search index…',
        failed: 'Could not load the search index. Please try again later.',
        none: (q) => 'No results for “' + q + '”. Try different keywords.',
        count: (n) => n + (n === 1 ? ' result' : ' results'),
      }
    : {
        recent: '最近更新',
        loading: '正在加载搜索索引…',
        failed: '搜索索引加载失败，请稍后再试。',
        none: (q) => '没有找到与「' + q + '」相关的内容，换个关键词试试。',
        count: (n) => '找到 ' + n + ' 条结果',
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

  function render(data) {
    const terms = termsOf(input.value);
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
            escapeHtml(item.path) +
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
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('site-search-open');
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
