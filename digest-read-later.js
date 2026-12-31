/* Save individual daily stories to the same local inbox used by /listen/. */
(() => {
  'use strict';
  const KEY = 'clarklu-listen-inbox-v1';
  const article = document.querySelector('article[data-share-article][data-share-type$="-daily"]');
  const match = location.pathname.match(/^\/(?:en\/)?p\/([a-z0-9-]+-daily-(\d{4}-\d{2}-\d{2}))\.html$/);
  if (!article || !match || article.dataset.readLaterReady) return;
  article.dataset.readLaterReady = '1';
  const [, slug, date] = match;
  const en = document.documentElement.lang === 'en';
  const t = (zh, english) => en ? english : zh;
  const safeURL = value => { try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  const read = () => { try { const data = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(data) ? data.filter(x => x && typeof x.id === 'string' && typeof x.slug === 'string') : []; } catch { return []; } };
  const same = (a, b) => a.id === b.id || (a.slug === b.slug && a.url && b.url && safeURL(a.url) === safeURL(b.url));
  const element = (tag, text, className) => { const el = document.createElement(tag); if (text) el.textContent = text; if (className) el.className = className; return el; };
  const label = article.dataset.shareMeta?.split(' · ')[0] || article.dataset.shareType;
  const episode = article.dataset.shareTitle || article.querySelector('h1')?.textContent || slug;
  const digestUrl = location.pathname;
  const stories = [];
  const style = element('style');
  style.textContent = `
    .digest-read-later-toolbar {display:flex; flex-wrap:wrap; align-items:center; gap:.4rem .8rem; margin:.85rem 0 1.1rem; font-size:.85rem; line-height:1.5;}
    .digest-read-later-toolbar a {font-weight:600; text-decoration:underline; text-underline-offset:3px;}
    .digest-read-later-toolbar [role="status"] {opacity:.8;}
    article .digest-read-later-save {display:inline-flex; align-items:center; justify-content:center; margin-inline-start:.55em; vertical-align:middle; font:500 .75rem/1.35 system-ui,sans-serif; color:inherit; background:transparent; border:1px solid currentColor; border-radius:999px; padding:.3rem .65rem; min-height:30px; cursor:pointer; white-space:nowrap;}
    article .digest-read-later-save[aria-pressed="true"] {background:color-mix(in srgb,currentColor 12%,transparent);}
    article .digest-read-later-save:focus-visible, .digest-read-later-toolbar a:focus-visible {outline:2px solid currentColor; outline-offset:3px;}
    @media(pointer:coarse) {article .digest-read-later-save {min-height:38px; padding:.4rem .75rem;}}
  `;
  document.head.append(style);
  const toolbar = element('div', '', 'digest-read-later-toolbar');
  const link = element('a'); link.href = (en ? '/en/listen/' : '/listen/') + '?inbox=1';
  link.target = '_blank'; link.rel = 'noopener';
  link.addEventListener('click', e => { if (window.ClarkGlobalInbox && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); window.ClarkGlobalInbox.open(); } });
  const status = element('span'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  toolbar.append(link, status);
  const heading = article.querySelector('h1');
  if (heading) heading.after(toolbar); else article.prepend(toolbar);

  function update() {
    const inbox = read();
    link.textContent = t('☆ 待读清单 (' + inbox.filter(x => !x.read).length + ') ↗', '☆ Read later (' + inbox.filter(x => !x.read).length + ') ↗');
    for (const story of stories) {
      const yes = inbox.some(x => same(x, story.entry));
      story.button.textContent = yes ? t('✓ 已保存', '✓ Saved') : t('☆ 稍后看', '☆ Save');
      story.button.setAttribute('aria-pressed', String(yes));
    }
  }
  function save(story) {
    const inbox = read(), entry = story.entry;
    if (inbox.some(x => same(x, entry))) { status.textContent = t('已在待读清单中', 'Already in your reading list'); update(); return; }
    if (inbox.length >= 1000) { status.textContent = t('清单已满，请先导出或移除条目。', 'List is full. Export or remove entries.'); return; }
    try {
      localStorage.setItem(KEY, JSON.stringify([{...entry, savedAt: new Date().toISOString()}, ...inbox]));
      status.textContent = t('已加入待读清单', 'Added to read later'); update(); window.dispatchEvent(new Event('clark-read-later-change'));
    } catch { status.textContent = t('保存失败：浏览器存储不可用。', 'Could not save: browser storage unavailable.'); }
  }

  const candidates = [...article.querySelectorAll('h3')].map(h => ({h, a:h.querySelector('a[href]'), inline:false}));
  // A few older Podcast digests have literal ### headings concatenated
  // into paragraphs/section headings. Accept only those explicit title links,
  // never the repeated listening-platform links in the surrounding prose.
  for (const a of article.querySelectorAll('p a[href], h4 a[href]')) {
    const prev = a.previousSibling;
    if (prev?.nodeType === Node.TEXT_NODE && /###\s*$/.test(prev.textContent)) candidates.push({h:a.parentElement,a,inline:true});
  }
  for (const {h, a, inline} of candidates) {
    const url = a && safeURL(a.getAttribute('href'));
    const title = a?.textContent.trim();
    if (!url || !title) continue;
    // The heading link is the actual source. Do not save summary links or
    // invent timestamps. Historic transcripts without topic mappings remain
    // valid reading entries, even though precise replay is unavailable.
    const snippet = !inline && h.nextElementSibling?.tagName === 'P' ? h.nextElementSibling.textContent.trim().slice(0, 1200) : '';
    const entry = {id:'news:' + slug + ':url:' + encodeURIComponent(url), slug, episode, source:label, date, digestUrl, title, url, position:null, snippet, read:false};
    const button = element('button', t('☆ 稍后看','☆ Save'), 'digest-read-later-save');
    button.type = 'button'; button.setAttribute('aria-label', t('稍后看：','Save for later: ') + title);
    button.setAttribute('aria-pressed','false');
    const story = {entry, button};
    button.addEventListener('click', () => save(story));
    if (inline) a.after(' ', button); else h.append(' ', button); stories.push(story);
  }
  update();
  // Reading remains instant, even if transcript loading fails. When there is an
  // exact URL match, enrich the bookmark with the verified cue position and ID.
  if (article.querySelector('audio[src]') && stories.length) {
    fetch('/uploads/transcripts/' + slug + '.json', {credentials:'same-origin'})
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.slug !== slug || data.topicSchemaVersion !== 1 || !Array.isArray(data.topics) || !Array.isArray(data.cues)) return;
        const lookup = new Map();
        for (const q of data.topics) {
          if (!Number.isInteger(q.fromCue) || !Number.isInteger(q.toCue) || q.fromCue < 0 || q.toCue < q.fromCue || q.toCue >= data.cues.length || !Array.isArray(q.items)) continue;
          const position = data.cues[q.fromCue]?.start;
          if (!Number.isFinite(position) || position < 0) continue;
          for (const item of q.items) {
            const url = safeURL(item?.url);
            if (url && typeof item.id === 'string' && !lookup.has(url)) lookup.set(url, {id:'news:' + slug + ':' + item.id, position});
          }
        }
        for (const story of stories) {
          const info = lookup.get(story.entry.url);
          if (info) Object.assign(story.entry, info);
        }
        const inbox = read(); let changed = false;
        const next = inbox.map(x => {
          if (x.slug !== slug || x.position != null || !x.url) return x;
          const info = lookup.get(safeURL(x.url));
          if (!info) return x;
          changed = true; return {...x, position:info.position};
        });
        if (changed) try { localStorage.setItem(KEY, JSON.stringify(next)); window.dispatchEvent(new Event('clark-read-later-change')); } catch {}
        update();
      }).catch(() => {});
  }
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) update(); });
  addEventListener('focus', update);
  addEventListener('clark-read-later-change', update);
})();
