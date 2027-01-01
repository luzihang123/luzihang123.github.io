(() => {
  'use strict';
  const article = document.querySelector('article[data-share-type="podcast-daily"]');
  if (!article || article.dataset.podcastQueue) return;
  const en = document.documentElement.lang === 'en';
  const t = (zh, english) => en ? english : zh;
  const summary = article.querySelector(':scope > audio[src]');
  const episodes = [...article.querySelectorAll('[data-episode-preview] audio[src]')];
  const tracks = [];
  if (summary) tracks.push({ audio: summary, title: t('AI 日报总结', 'AI digest summary') });
  for (const audio of episodes) {
    if (!audio.getAttribute('src')?.trim()) continue;
    const block = audio.closest('[data-episode-preview]');
    let heading = block.previousElementSibling;
    while (heading && heading.tagName !== 'H3') heading = heading.previousElementSibling;
    tracks.push({ audio, title: heading?.textContent.trim() || t('播客节目', 'Podcast episode') });
  }
  if (tracks.length < 2) return;
  article.dataset.podcastQueue = '1';
  document.body.classList.add('podcast-queue-active');

  const panel = document.createElement('section');
  panel.className = 'podcast-queue';
  panel.setAttribute('aria-label', t('播客连续播放', 'Podcast queue'));
  panel.innerHTML = `<div class="podcast-queue-heading"><strong>${t('连续收听', 'Continuous listening')}</strong>
    <label><input type="checkbox" data-pq="auto" checked> ${t('自动下一集', 'Auto-next')}</label></div>
    <div class="podcast-queue-controls">
      <button type="button" data-pq="play">${t('▶ 连续播放', '▶ Play queue')}</button>
      <button type="button" data-pq="prev" aria-label="${t('上一集', 'Previous')}">‹</button>
      <button type="button" data-pq="next" aria-label="${t('下一集', 'Next')}">›</button>
      <label>${t('倍速', 'Speed')} <select data-pq="rate" aria-label="${t('倍速', 'Playback speed')}">
        <option value="1">1×</option><option value="1.2" selected>1.2×</option><option value="1.5">1.5×</option><option value="2">2×</option>
      </select></label>
    </div>
    <select data-pq="track" aria-label="${t('选择节目', 'Choose episode')}"></select>
    <div class="podcast-queue-progress"><input type="range" data-pq="seek" min="0" max="1000" value="0" disabled aria-label="${t('播放进度', 'Playback progress')}"><span data-pq="time">0:00 / 0:00</span></div>
    <div class="podcast-queue-status" data-pq="status" role="status" aria-live="polite"></div>`;
  const css = document.createElement('style');
  css.textContent = `
    article[data-podcast-queue] .podcast-queue{position:sticky;top:0;z-index:6;box-sizing:border-box;margin:1rem 0;padding:.75rem;border:1px solid var(--line,#8792a5);border-radius:12px;background:var(--paper,#f7f8fa);color:var(--ink,#20242c);font:inherit;box-shadow:0 3px 8px #0001}
    html[data-theme="dark"] article[data-podcast-queue] .podcast-queue{background:var(--paper,#161922);color:var(--ink,#e7ebf3)}
    .podcast-queue-heading,.podcast-queue-controls{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap}
    .podcast-queue-heading{justify-content:space-between;margin-bottom:.45rem}
    .podcast-queue label{font-size:.82rem;display:inline-flex;align-items:center;gap:.25rem;white-space:nowrap;margin:0}
    .podcast-queue input[type="checkbox"]{width:16px;height:16px;min-width:16px;min-height:16px;margin:0;padding:0;accent-color:var(--blue,#375c9b);flex:none}
    .podcast-queue-heading strong{font-size:.98rem}
    .podcast-queue button,.podcast-queue select{font:inherit;font-size:.85rem;padding:.3rem .5rem;border:1px solid currentColor;border-radius:6px;background:transparent;color:inherit;min-height:34px}
    .podcast-queue select option{color:var(--ink,#161922);background:var(--paper,#f7f8fa)}
    .podcast-queue button:disabled{opacity:.4}
    .podcast-queue button[data-pq="play"]{font-weight:700}
    .podcast-queue select[data-pq="track"]{display:block;box-sizing:border-box;width:100%;margin-top:.4rem}
    .podcast-queue-progress{display:flex;align-items:center;gap:.5rem;font-size:.75rem;margin-top:.35rem}.podcast-queue-progress input{flex:1;min-width:0;max-width:100%;accent-color:var(--blue,#375c9b)}
    .podcast-queue-status{font-size:.78rem;line-height:1.35;margin-top:.4rem;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
    body.podcast-queue-active .mini-audio-bar{display:none!important}
    @media(max-width:520px){.podcast-queue{position:sticky;top:0!important}.podcast-queue-controls{gap:.35rem}.podcast-queue-status{font-size:.74rem}}
  `;
  document.head.append(css);
  const anchor = summary || article.querySelector('h1');
  anchor.after(panel);
  const find = name => panel.querySelector('[data-pq="' + name + '"]');
  const auto = find('auto'), button = find('play'), prev = find('prev'), next = find('next');
  const rate = find('rate'), select = find('track'), status = find('status');
  const seek = find('seek'), time = find('time');
  function format(seconds) {
    const n = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
    return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  }
  function progress() {
    const audio = tracks[current].audio;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    time.textContent = format(audio.currentTime) + ' / ' + format(duration);
    seek.disabled = !duration;
    seek.value = duration ? String(Math.round(audio.currentTime / duration * 1000)) : '0';
  }
  tracks.forEach((track, i) => {
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = (i + 1) + '. ' + track.title;
    select.append(option);
  });
  let current = 0, revision = 0, completed = false, message = '', started = false;
  const desiredRate = () => Number(rate.value) || 1.2;
  const applyRate = audio => {
    try { audio.defaultPlaybackRate = desiredRate(); audio.playbackRate = desiredRate(); } catch {}
  };
  function sync() {
    const track = tracks[current];
    const playing = !track.audio.paused && !track.audio.ended;
    select.value = String(current);
    progress();
    button.textContent = playing ? t('Ⅱ 暂停', 'Ⅱ Pause') : completed ? t('↻ 重新播放', '↻ Replay queue') : started ? t('▶ 播放', '▶ Play') : t('▶ 连续播放', '▶ Play queue');
    prev.disabled = current === 0;
    next.disabled = current === tracks.length - 1;
    status.textContent = (current + 1) + ' / ' + tracks.length + ' · ' + track.title + (message ? ' · ' + message : '');
  }
  function stopOthers(audio) {
    for (const other of article.querySelectorAll('audio')) if (other !== audio) other.pause();
  }
  function playAt(index, restart = false) {
    if (index < 0 || index >= tracks.length) return;
    const token = ++revision;
    const audio = tracks[index].audio;
    current = index; completed = false; started = true; message = '';
    stopOthers(audio);
    if (audio.error) audio.load();
    if (restart || audio.ended) { try { audio.currentTime = 0; } catch {} }
    applyRate(audio);
    sync();
    let pending;
    try { pending = audio.play(); }
    catch { message = t('播放失败，可重试或下一集', 'Could not play; retry or go next'); sync(); return; }
    Promise.resolve(pending).catch(error => {
      if (token !== revision || current !== index) return;
      message = error?.name === 'NotAllowedError' ? t('浏览器需要点击播放', 'Tap Play to continue') : t('播放失败，可重试或下一集', 'Could not play; retry or go next');
      sync();
    });
  }
  for (const [index, track] of tracks.entries()) {
    const audio = track.audio;
    applyRate(audio);
    audio.addEventListener('play', () => {
      if (audio.paused) return;
      if (current !== index) { ++revision; current = index; }
      started = true; completed = false; message = '';
      stopOthers(audio);
      applyRate(audio);
      sync();
    });
    audio.addEventListener('loadedmetadata', () => { applyRate(audio); if (current === index) progress(); });
    for (const event of ['timeupdate', 'durationchange', 'seeked']) audio.addEventListener(event, () => { if (current === index) progress(); });
    audio.addEventListener('pause', () => { if (current === index) sync(); });
    audio.addEventListener('ended', () => {
      if (current !== index || !audio.ended) return;
      if (!auto.checked) { message = t('本集已结束', 'Episode finished'); sync(); return; }
      if (index + 1 === tracks.length) {
        completed = true; message = t('本期节目已全部播放完毕', 'All episodes finished'); sync(); return;
      }
      playAt(index + 1, true);
    });
    audio.addEventListener('error', () => {
      if (current !== index || !started) return;
      message = t('音频暂不可用，可重试或下一集', 'Audio unavailable; retry or go next'); sync();
    });
  }
  button.addEventListener('click', () => {
    const audio = tracks[current].audio;
    if (!audio.paused && !audio.ended) { ++revision; audio.pause(); sync(); }
    else if (completed) playAt(0, true);
    else playAt(current, audio.ended);
  });
  prev.addEventListener('click', () => playAt(current - 1, true));
  next.addEventListener('click', () => playAt(current + 1, true));
  select.addEventListener('change', () => playAt(Number(select.value), true));
  seek.addEventListener('input', () => { const audio = tracks[current].audio; if (Number.isFinite(audio.duration)) { try { audio.currentTime = Number(seek.value) / 1000 * audio.duration; } catch {} } });
  rate.addEventListener('change', () => { for (const track of tracks) applyRate(track.audio); });
  window.addEventListener('pagehide', () => { ++revision; for (const track of tracks) track.audio.pause(); });
  sync();
})();
