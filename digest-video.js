(() => {
  const article = document.querySelector('article');
  const kind = article?.dataset.shareType ||
    location.pathname.match(/\/p\/(bilibili-daily|youtube-daily)-/)?.[1];
  if (!article || !['bilibili-daily', 'youtube-daily'].includes(kind)) return;

  const en = document.documentElement.lang.startsWith('en');
  const play = en ? '▶ Play here' : '▶ 站内播放';
  const close = en ? 'Close player' : '收起播放器';
  const original = en ? 'Watch original ↗' : '看原视频 ↗';
  let active;

  function embedUrl(link) {
    const url = new URL(link.href);
    if (url.protocol !== 'https:') return;
    if (kind === 'bilibili-daily') {
      if (!['www.bilibili.com', 'bilibili.com'].includes(url.hostname)) return;
      const id = url.pathname.match(/^\/video\/(BV[0-9A-Za-z]{10})\/?$/)?.[1];
      if (!id) return;
      const target = new URL('https://player.bilibili.com/player.html');
      target.searchParams.set('bvid', id);
      target.searchParams.set('autoplay', '1');
      const page = url.searchParams.get('p');
      if (page && /^[1-9][0-9]{0,3}$/.test(page)) target.searchParams.set('page', page);
      return target.href;
    }
    let id;
    if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
    if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') :
        url.pathname.match(/^\/(?:shorts|live)\/([^/]+)\/?$/)?.[1];
    }
    if (!id || !/^[0-9A-Za-z_-]{11}$/.test(id)) return;
    const target = new URL('https://www.youtube-nocookie.com/embed/' + id);
    target.searchParams.set('autoplay', '1');
    target.searchParams.set('playsinline', '1');
    return target.href;
  }

  function closeActive() {
    if (!active) return;
    active.panel.replaceChildren();
    active.panel.hidden = true;
    active.button.setAttribute('aria-expanded', 'false');
    active.button.textContent = play;
    active = undefined;
  }

  const headings = article.querySelectorAll('h3');
  headings.forEach((heading, index) => {
    const link = heading.querySelector('a[href]');
    const src = link && embedUrl(link);
    if (!src) return;
    const entry = document.createElement('div');
    entry.className = 'digest-video';
    const actions = document.createElement('div');
    actions.className = 'digest-video-actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.textContent = play;
    const fallback = document.createElement('a');
    fallback.href = link.href;
    fallback.target = '_blank';
    fallback.rel = 'noopener noreferrer';
    fallback.textContent = original;
    const panel = document.createElement('div');
    panel.className = 'digest-video-panel';
    panel.id = 'digest-video-player-' + index;
    panel.hidden = true;
    button.setAttribute('aria-controls', panel.id);
    actions.append(button, fallback);
    entry.append(actions, panel);

    let end = heading;
    while (end.nextElementSibling?.matches('p, ul, ol, blockquote, figure')) {
      end = end.nextElementSibling;
    }
    end.after(entry);

    button.addEventListener('click', () => {
      if (active?.button === button) {
        closeActive();
        return;
      }
      const before = button.getBoundingClientRect().top;
      closeActive();
      const frame = document.createElement('iframe');
      frame.title = link.textContent.trim() || (en ? 'Video player' : '视频播放器');
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.src = src;
      const hint = document.createElement('p');
      hint.className = 'digest-video-hint';
      hint.textContent = en ? 'If playback is unavailable here, use “Watch original” above.' :
        '如果此处无法播放，可点上方「看原视频」。';
      panel.append(frame, hint);
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      button.textContent = close;
      active = { button, panel };
      const shift = button.getBoundingClientRect().top - before;
      if (Math.abs(shift) > 2) window.scrollBy({top: shift, behavior: 'instant'});
    });
  });

  article.addEventListener('click', (event) => {
    if (event.target.closest?.('[data-filter]')) closeActive();
  });
})();
