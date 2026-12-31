/* Global entry to the existing read-later inbox. The renderer and storage
   contract remain in listen-inbox.js; no second list or server state. */
(() => {
  'use strict';
  if (!window.ClarkListenInbox || window.ClarkGlobalInbox || document.querySelector('#listen-inbox')) return;
  const en = document.documentElement.lang === 'en';
  const t = (zh, english) => en ? english : zh;
  const el = (tag, attrs = {}, label = '') => {
    const node = document.createElement(tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    if (label) node.textContent = label;
    return node;
  };
  const style = el('style');
  style.textContent = `
    .clark-global-inbox {font:14px/1.5 system-ui,-apple-system,"PingFang SC",sans-serif;color:var(--ink,#e6edf3);}
    .clark-global-inbox-entry {position:fixed;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:57;display:inline-flex;align-items:center;gap:7px;white-space:nowrap;min-height:42px;padding:8px 12px;border:1px solid var(--line,#46505e);border-radius:999px;background:var(--paper,#161b22);color:var(--ink,#e6edf3);box-shadow:0 4px 18px #0003;font:600 13px/1.3 system-ui,-apple-system,sans-serif;cursor:pointer;}
    .clark-global-inbox-entry svg {width:18px;height:18px;flex:none;stroke:currentColor;}
    .clark-global-inbox-entry #listen-inbox-count {font-size:12px;min-width:21px;min-height:21px;padding:2px 5px;border-radius:999px;background:var(--tint,#334155);display:inline-grid;place-items:center;font-variant-numeric:tabular-nums;}
    .clark-global-inbox-entry:focus-visible,.clark-global-inbox button:focus-visible,.clark-global-inbox select:focus-visible,.clark-global-inbox a:focus-visible {outline:2px solid var(--link,#79aef8);outline-offset:3px;}
    .clark-global-inbox-entry.clark-feed-inbox-entry {position:relative;right:auto;bottom:auto;z-index:auto;padding:5px 8px;gap:4px;min-height:32px;box-shadow:none;color:inherit;background:transparent;border-color:currentColor;font-size:12px;flex-shrink:0;}
    .clark-feed-inbox-entry .clark-global-inbox-label {display:none;}
    .clark-global-inbox dialog {box-sizing:border-box;width:min(640px,calc(100vw - 26px));max-width:none;max-height:calc(100dvh - 36px);overflow:auto;overscroll-behavior:contain;margin:auto;padding:18px;border:1px solid var(--line,#46505e);border-radius:15px;background:var(--paper,#161b22);color:var(--ink,#e6edf3);box-shadow:0 20px 65px #0007;text-align:left;}
    .clark-global-inbox dialog::backdrop {background:rgba(0,0,0,.43);}
    .clark-global-inbox .listen-inbox-head {display:flex;align-items:start;justify-content:space-between;gap:8px;}
    .clark-global-inbox .listen-inbox-head h2 {font:650 18px/1.4 system-ui,sans-serif;margin:0 0 5px;color:inherit;}
    .clark-global-inbox .listen-inbox-head p {font-size:12px;color:var(--muted,#a8b1bc);margin:0 0 13px;}
    .clark-global-inbox .listen-inbox-tools {display:flex;align-items:center;flex-wrap:wrap;gap:7px;padding-bottom:12px;border-bottom:1px solid var(--line,#46505e);}
    .clark-global-inbox dialog button,.clark-global-inbox dialog select {font:inherit;font-size:13px;border:1px solid var(--line,#46505e);border-radius:7px;color:inherit;background:var(--tint,#293241);padding:7px 10px;cursor:pointer;}
    .clark-global-inbox dialog button:disabled {opacity:.45;cursor:default;}
    .clark-global-inbox .listen-inbox-card {margin:0;padding:14px 0;border-bottom:1px solid var(--line,#46505e);overflow-wrap:anywhere;color:inherit;}
    .clark-global-inbox .listen-inbox-card small {color:var(--muted,#a8b1bc);font-size:12px;}
    .clark-global-inbox .listen-inbox-card h3 {color:inherit;font:600 15px/1.5 system-ui,sans-serif;margin:5px 0 8px;}
    .clark-global-inbox .listen-inbox-card p {font:13px/1.6 system-ui,sans-serif;margin:5px 0 9px;color:inherit;}
    .clark-global-inbox .listen-inbox-card-actions {display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:13px;}
    .clark-global-inbox .listen-inbox-card-actions a {color:var(--link,#80b8ff);text-underline-offset:3px;}
    .clark-global-inbox #listen-inbox-status {font-size:12px;color:var(--muted,#a8b1bc);margin:7px 0;}
    .clark-global-inbox #listen-inbox-status:empty {display:none;}
    .clark-global-inbox .listen-inbox-empty {margin:14px 0 4px;font-size:14px;}
    /* On a narrow article window reserve space above the central audio dock. */
    @media(max-width:1060px) {.clark-global-inbox.has-article-audio .clark-global-inbox-entry:not(.clark-feed-inbox-entry) {bottom:calc(94px + env(safe-area-inset-bottom,0px));}}
    @media(max-width:480px) {.clark-global-inbox-entry:not(.clark-feed-inbox-entry) {right:calc(10px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));min-height:40px;padding:7px 10px;}.clark-global-inbox dialog{padding:13px;max-height:calc(100dvh - 22px);}.clark-global-inbox .listen-inbox-card-actions{gap:6px;}}
  `;
  document.head.append(style);
  const root = el('div',{class:'clark-global-inbox'});
  if (document.querySelector('article[data-share-article] > audio')) root.classList.add('has-article-audio');
  const launch = el('button',{type:'button',id:'listen-inbox-open',class:'clark-global-inbox-entry','aria-label':t('资讯收件箱','News inbox'),'aria-haspopup':'dialog'});
  // Use a static SVG icon, no HTML from user or saved content.
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('fill','none'); svg.setAttribute('stroke-width','1.7'); svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d','M6 4h12l3 9v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6l3-9Zm-3 9h5l2 3h4l2-3h5'); path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');svg.append(path);
  launch.append(svg,el('span',{class:'clark-global-inbox-label'},t('资讯收件箱','News inbox')),el('span',{id:'listen-inbox-count','aria-live':'polite'},'0'));
  const dialog=el('dialog',{id:'listen-inbox','aria-labelledby':'listen-inbox-title'});
  const head=el('div',{class:'listen-inbox-head'}), title=el('div');
  title.append(el('h2',{id:'listen-inbox-title'},t('稍后看 · 资讯收件箱','Read later · News inbox')),el('p',{},t('阅读与收听共用，保存于本浏览器。','Shared by reading and listening; saved on this browser.')));
  head.append(title,el('button',{type:'button',id:'listen-inbox-close','aria-label':t('关闭','Close')},'×'));
  const tools=el('div',{class:'listen-inbox-tools'}), filter=el('select',{id:'listen-inbox-filter','aria-label':t('阅读状态','Reading status')});
  for (const [value,label] of [['unread',t('待看','Unread')],['all',t('全部','All')],['read',t('已看','Read')]]) filter.append(el('option',{value},label));
  tools.append(filter,el('button',{type:'button',id:'listen-inbox-export'},t('导出 Markdown','Export Markdown')));
  dialog.append(head,tools,el('p',{id:'listen-inbox-status',role:'status','aria-live':'polite'}),el('div',{id:'listen-inbox-list'}));
  const mark=el('button',{id:'listen-mark',type:'button',hidden:''});
  root.append(launch,dialog,mark,el('div',{id:'listen-current-topic',hidden:''}));
  document.body.append(root);
  // Register the same view/controller as the listening page. No audio object
  // means no playback shortcuts or guessed timeline entries.
  window.ClarkGlobalInbox = window.ClarkListenInbox(root,null,()=>null,[],()=>'',()=>{},()=> '');
  const feedTools = document.querySelector('.feed-top-tools');
  if (feedTools) {
    launch.classList.add('clark-feed-inbox-entry');
    // Keep the launch control in its root for the renderer's ID lookups.
    // A display-contents wrapper places the entry in the feed toolbar while
    // the dialog remains in the same root and opens in the browser top layer.
    root.style.display='contents';
    feedTools.insertBefore(root,feedTools.querySelector('.feed-view-label'));
  }
  dialog.addEventListener('keydown',e=>{
    // Feed's remote/keyboard shortcuts act on the playback queue. Keep
    // inbox navigation separate while the modal is open.
    e.stopPropagation();
    if (['Escape','Backspace','BrowserBack','GoBack'].includes(e.key)) {e.preventDefault();dialog.close();return;}
    if (document.querySelector('[data-feed-app][data-view="tv"]') && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
      if (e.target.closest('select') && ['ArrowUp','ArrowDown'].includes(e.key)) return;
      const controls=[...dialog.querySelectorAll('button:not(:disabled),a[href],select')].filter(x=>x.getClientRects().length);
      if (!controls.length) return;
      const delta=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;
      const i=controls.indexOf(document.activeElement);
      e.preventDefault();controls[(i<0?(delta>0?0:controls.length-1):(i+delta+controls.length)%controls.length)].focus();
    }
  });
  launch.addEventListener('keydown',e=>{
    // Let arrows reach Feed's native D-pad focus algorithm when closed;
    // stop OK/Space only, so clicking the launcher doesn't toggle video.
    if (e.key==='Enter'||e.key===' ') e.stopPropagation();
  });
  dialog.addEventListener('close',()=>launch.focus({preventScroll:true}));
})();
