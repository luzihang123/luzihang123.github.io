/* Local, cross-episode reading inbox. No network writes or account required. */
(() => {
  'use strict';
  const KEY = 'clarklu-listen-inbox-v1';
  window.ClarkListenInbox = function createInbox(root, audio, getTrack, trackList, articleUrl, replay, slugOf) {
    const $ = id => root.querySelector('#' + id);
    const standalone = !audio;
    const isEn = document.documentElement.lang === 'en';
    const t = (zh, en) => isEn ? en : zh;
    const dialog = $('listen-inbox');
    const mark = $('listen-mark');
    const count = $('listen-inbox-count');
    const list = $('listen-inbox-list');
    const filter = $('listen-inbox-filter');
    const status = $('listen-inbox-status');
    const currentTopic = $('listen-current-topic');
    let clearButton;
    let transcriptTrack = null, transcript = null, signature = '';
    const format = seconds => { const n = Math.max(0, Math.floor(Number(seconds) || 0)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
    const safeURL = value => { try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
    const digest = value => { try { const u = new URL(value, location.origin); return u.origin === location.origin && /^\/(?:en\/)?p\//.test(u.pathname) ? u.pathname + u.search : ''; } catch { return ''; } };
    function element(tag, text, cls) { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
    function anchor(url, text) { const a = element('a', text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
    function button(text, action) { const b = element('button', text); b.type = 'button'; b.addEventListener('click', action); return b; }
    function read() { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x.id === 'string' && typeof x.slug === 'string').slice(0, 1000) : []; } catch { return []; } }
    let inbox = read();
    function write(next) { try { localStorage.setItem(KEY, JSON.stringify(next)); inbox = next; window.dispatchEvent(new Event('clark-read-later-change')); return true; } catch { status.textContent = t('保存失败：浏览器存储不可用。', 'Could not save: browser storage unavailable.'); return false; } }
    function same(a, b) { return a.id === b.id || !!(a.slug && a.slug === b.slug && a.url && b.url && safeURL(a.url) === safeURL(b.url)); }
    function saved(e) { return inbox.some(x => same(x, e)); }
    const hasPosition = e => typeof e.position === 'number' && Number.isFinite(e.position) && e.position >= 0;
    function topicFor(data, index) {
      if (data?.topicSchemaVersion !== 1 || !Array.isArray(data.topics) || index < 0) return null;
      return data.topics.find(q => Number.isInteger(q.fromCue) && Number.isInteger(q.toCue) && q.fromCue >= 0 && q.toCue < data.cues.length && q.fromCue <= index && index <= q.toCue && Array.isArray(q.items)) || null;
    }
    function entries(cueOverride) {
      const track = getTrack(); if (!track) return [];
      const slug = slugOf(track), data = transcriptTrack === track ? transcript : null;
      const time = Math.max(0, audio.currentTime || 0), cues = data?.cues || [];
      let i = -1;
      if (Number.isInteger(cueOverride)) i = cueOverride;
      else for (let k = 0; k < cues.length; k++) { if (cues[k].start <= time + 0.05) i = k; else break; }
      const topic = topicFor(data, i);
      const episode = track.querySelector('span')?.textContent || slug;
      const base = {slug, episode, source: track.dataset.name || track.dataset.type, date: track.dataset.date || '', digestUrl: digest(articleUrl(track)), read: false, savedAt: new Date().toISOString()};
      if (topic) {
        const snippet = cues.slice(topic.fromCue, topic.toCue + 1).map(c => c.text).join(' ');
        const mapped = topic.items.filter(x => x && typeof x.id === 'string' && typeof x.title === 'string' && safeURL(x.url)).map(x => ({...base, id: 'news:' + slug + ':' + x.id, title: x.title, url: safeURL(x.url), position: Number(cues[topic.fromCue].start) || 0, snippet}));
        if (mapped.length) return mapped;
      }
      const cue = cues[i], position = cue ? Math.max(0, Number(cue.start) || 0) : Math.floor(time);
      return [{...base, id: 'clip:' + slug + ':' + Math.round(position * 1000), title: cue?.text || episode, url: '', position, snippet: cue?.text || ''}];
    }
    function chapterButtons() {
      for (const b of root.querySelectorAll('[data-inbox-source-id]')) {
        const yes = saved({id: b.dataset.inboxSourceId, slug:b.dataset.inboxSlug, url:b.dataset.inboxUrl}); b.textContent = yes ? t('✓ 已保存', '✓ Saved') : t('☆ 稍后看', '☆ Save'); b.setAttribute('aria-pressed', String(yes));
      }
    }
    function update(force = false) {
      const current = entries(), sig = current.map(e => e.id + ':' + saved(e)).join('|');
      if (!force && sig === signature) return; signature = sig;
      mark.disabled = !current.length; const marked = !!current.length && current.every(saved);
      mark.setAttribute('aria-pressed', String(marked));
      mark.textContent = marked ? t('✓ 已保存', '✓ Saved') : current.length > 1 ? t('☆ 稍后看当前 ' + current.length + ' 条', '☆ Save ' + current.length + ' stories') : current[0]?.url ? t('☆ 稍后看当前条', '☆ Save current story') : t('☆ 保存当前时间点', '☆ Save timestamp');
      currentTopic.replaceChildren(); const linked = current.filter(e => e.url); currentTopic.hidden = !linked.length;
      for (const e of linked) { const row = element('div', '', 'listen-current-row'); row.append(element('span', e.title), anchor(e.url, t('原链接 ↗', 'Source ↗'))); currentTopic.append(row); }
    }
    function render() {
      inbox = read(); if (clearButton) clearButton.disabled = inbox.length === 0; count.textContent = String(inbox.filter(x => !x.read).length); list.replaceChildren();
      const selected = inbox.filter(x => filter.value === 'all' || (filter.value === 'read' ? x.read : !x.read));
      if (!selected.length) { list.append(element('p', t('暂无条目。阅读或收听时，点一下☆保存感兴趣的资讯。', 'Nothing here yet. Save interesting stories while reading or listening.'), 'listen-inbox-empty')); return; }
      for (const e of selected) {
        const card = element('article', '', 'listen-inbox-card'); card.dataset.inboxId = e.id;
        card.append(element('small', [e.source, e.date, hasPosition(e) ? format(e.position) : '', e.read ? t('已看', 'Read') : t('待看', 'Unread')].filter(Boolean).join(' · ')), element('h3', e.title || e.episode));
        if (e.snippet && e.snippet !== e.title) card.append(element('p', e.snippet));
        const actions = element('div', '', 'listen-inbox-card-actions');
        const url = safeURL(e.url), page = digest(e.digestUrl);
        if (url) actions.append(anchor(url, t('原链接 ↗', 'Source ↗')));
        if (page) actions.append(anchor(page, t('日报 ↗', 'Digest ↗')));
        if (hasPosition(e) && trackList.some(x => slugOf(x) === e.slug)) actions.append(button(t('重听 ' + format(e.position), 'Replay ' + format(e.position)), () => { dialog.close(); replay(e); }));
        else if (standalone && hasPosition(e)) actions.append(anchor((isEn ? '/en/listen/' : '/listen/') + '?inbox=1', t('去收听页重听', 'Replay from Listen')));
        actions.append(button(e.read ? t('设为待看', 'Mark unread') : t('标记已看', 'Mark read'), () => modify(e.id, false)), button(t('移除', 'Remove'), () => modify(e.id, true)));
        card.append(actions); list.append(card);
      }
    }
    function save(selected) {
      if (!selected.length) return; inbox = read();
      let enriched = false;
      const next = inbox.map(x => {
        const e = selected.find(y => same(x, y) && hasPosition(y));
        if (!e || hasPosition(x)) return x;
        enriched = true; return {...x, position:e.position, snippet:x.snippet || e.snippet};
      });
      const added = selected.filter((e, i) => !saved(e) && !selected.slice(0, i).some(x => same(x, e)));
      if (!added.length) {
        if (enriched) { if (!write(next)) return; render(); }
        status.textContent = t('已在稍后看清单中', 'Already in your reading list'); update(true); chapterButtons(); return;
      }
      if (inbox.length + added.length > 1000) { status.textContent = t('清单已满，请先导出或移除部分条目。', 'List is full. Export or remove some entries.'); return; }
      if (write([...added, ...next])) { status.textContent = t('已保存 ' + added.length + ' 条，继续收听', 'Saved ' + added.length + ' · playback continues'); render(); update(true); chapterButtons(); }
    }
    function modify(id, remove) { inbox = read(); const next = remove ? inbox.filter(x => x.id !== id) : inbox.map(x => x.id === id ? {...x, read: !x.read} : x); if (write(next)) { render(); update(true); chapterButtons(); } }
    function chapter(data, index) {
      const topic = topicFor(data, index); if (!topic || topic.fromCue !== index) return null;
      const linked = entries(index).filter(e => e.url); if (!linked.length) return null;
      const head = element('div', '', 'listen-topic-heading'); head.append(element('small', t('资讯 · ', 'Story · ') + format(topic.start)));
      for (const e of linked) {
        const row = element('div', '', 'listen-topic-row'), actions = element('span', '', 'listen-topic-actions');
        const b = button(saved(e) ? t('✓ 已保存', '✓ Saved') : t('☆ 稍后看', '☆ Save'), () => save([e]));
        b.dataset.inboxSourceId = e.id; b.dataset.inboxSlug = e.slug; b.dataset.inboxUrl = e.url; b.setAttribute('aria-pressed', String(saved(e)));
        actions.append(anchor(e.url, t('原链接 ↗', 'Source ↗')), b); row.append(element('strong', e.title), actions); head.append(row);
      }
      return head;
    }
    function download() {
      inbox = read(); const clean = v => String(v || '').replace(/[\r\n]+/g, ' ').replace(/([\\`*_{}\[\]<>#])/g, '\\$1');
      const lines = ['# ' + t('稍后看 · 资讯清单', 'Read later'), ''];
      for (const e of inbox) { lines.push('- [' + (e.read ? 'x' : ' ') + '] ' + clean(e.title || e.episode), '  - ' + clean([e.source, e.date, hasPosition(e) ? format(e.position) : ''].filter(Boolean).join(' · '))); const u = safeURL(e.url), d = digest(e.digestUrl); if (u) lines.push('  - ' + t('原链接', 'Source') + ': <' + u + '>'); if (d) lines.push('  - ' + t('日报', 'Digest') + ': <' + location.origin + d + '>'); if (e.snippet) lines.push('  - ' + clean(e.snippet)); }
      const u = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], {type: 'text/markdown;charset=utf-8'})), a = element('a'); a.href = u; a.download = 'clarklu-read-later-' + new Date().toISOString().slice(0, 10) + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
    clearButton = button(t('清空清单', 'Clear list'), () => {
      inbox = read();
      if (!inbox.length) return;
      const message = t('确定清空全部 ' + inbox.length + ' 条资讯（含已看）？此操作无法撤销。', 'Clear all ' + inbox.length + ' saved stories, including read items? This cannot be undone.');
      if (!window.confirm(message)) return;
      if (write([])) { status.textContent = t('待读清单已清空', 'Reading list cleared'); render(); update(true); chapterButtons(); }
    });
    clearButton.id = 'listen-inbox-clear';
    clearButton.className = $('listen-inbox-export').className;
    $('listen-inbox-export').parentElement.style.flexWrap = 'wrap';
    $('listen-inbox-export').after(clearButton);
    mark.addEventListener('click', () => save(entries())); $('listen-inbox-open').addEventListener('click', () => { render(); if (!dialog.open) dialog.showModal(); }); $('listen-inbox-close').addEventListener('click', () => dialog.close()); filter.addEventListener('change', render); $('listen-inbox-export').addEventListener('click', download);
    function refresh() { render(); update(true); chapterButtons(); }
    window.addEventListener('storage', e => { if (e.key === KEY || e.key === null) refresh(); });
    window.addEventListener('clark-read-later-change', refresh);
    window.addEventListener('focus', refresh);
    if (!standalone) window.addEventListener('keydown', e => { if (e.key.toLowerCase() === 's' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !dialog.open && !e.target.closest?.('input,textarea,select,button,a,[contenteditable]')) { e.preventDefault(); save(entries()); } });
    render();
    if (new URLSearchParams(location.search).get('inbox') === '1') {
      if (!dialog.open) dialog.showModal();
      const url = new URL(location.href); url.searchParams.delete('inbox');
      history.replaceState(history.state, '', url);
    }
    return {update, chapter, open() { render(); if (!dialog.open) dialog.showModal(); }, setTranscript(track, data) { transcriptTrack = track; transcript = data; update(true); }};
  };
})();
