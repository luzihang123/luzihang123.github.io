#!/usr/bin/env python3
"""Rebuild the homepage text list from generated post pages.

Reads X 日报 headlines from each issue page and essay excerpts from the
existing paginated indexes, then rewrites the marked block in index.html.
Also adds 首页 / X 日报 / 文章 / 说说 / 归档 / 关于 to the shared nav.
Does not edit p/x-daily-*.html (those pages do not use this nav markup).

Re-run from the repo root after a new generated post is added:

    python3 scripts/build-home-text-list.py
"""

from __future__ import annotations

import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

NAV_OLD = (
    '<div class="menus_items">'
    '<div class="menus_item"><a class="site-page" href="/">'
    '<i class="fa-fw fas fa-home"></i><span> Home</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/s/">'
    '<i class="fa-fw fas fa-comment-dots"></i><span> 说说</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/tags/X-%E6%97%A5%E6%8A%A5/">'
    '<i class="fa-fw fas fa-newspaper"></i><span> X 日报</span></a></div>'
    "</div>"
)

NAV_NEW = (
    '<div class="menus_items">'
    '<div class="menus_item"><a class="site-page" href="/">'
    '<i class="fa-fw fas fa-home"></i><span> 首页</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/tags/X-%E6%97%A5%E6%8A%A5/">'
    '<i class="fa-fw fas fa-newspaper"></i><span> X 日报</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/#home-essays">'
    '<i class="fa-fw fas fa-book-open"></i><span> 文章</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/s/">'
    '<i class="fa-fw fas fa-comment-dots"></i><span> 说说</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/archives/">'
    '<i class="fa-fw fas fa-archive"></i><span> 归档</span></a></div>'
    '<div class="menus_item"><a class="site-page" href="/about/">'
    '<i class="fa-fw fas fa-user"></i><span> 关于</span></a></div>'
    "</div>"
)

FONT_LINKS = (
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/noto-serif-sc@5.2.8/400.css">'
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/noto-serif-sc@5.2.8/600.css">'
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/noto-serif-sc@5.2.8/700.css">'
    '<link rel="stylesheet" href="/css/home-text-list.css">'
)

START = "<!-- home-text-list:start -->"
END = "<!-- home-text-list:end -->"
WEEKDAY_RE = re.compile(r"(\d+\s*月\s*\d+\s*日)\s*·\s*(星期[一二三四五六日天])")
HEAD_RE = re.compile(r'<h3><a href="[^"]+">([^<]+)</a>')
ITEM_RE = re.compile(
    r'<a class="article-title" href="([^"]+)" title="([^"]*)">.*?'
    r'<time datetime="([^"]+)"[^>]*>([^<]+)</time>'
    r'(?:.*?<a class="article-meta__categories" href="([^"]*)">([^<]*)</a>)?'
    r'.*?<div class="content">(.*?)</div>',
    re.S,
)


def clean_text(raw: str, limit: int = 160) -> str:
    text = html.unescape(re.sub(r"<[^>]+>", "", raw))
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > limit:
        text = text[:limit].rstrip()
    return text


def load_dailies() -> list[dict]:
    issues = []
    for path in sorted((ROOT / "p").glob("x-daily-*.html")):
        slug = path.stem
        date = slug.removeprefix("x-daily-")
        text = path.read_text(encoding="utf-8", errors="replace")
        heads = [html.unescape(item).strip() for item in HEAD_RE.findall(text)]
        if len(heads) < 2:
            raise SystemExit(f"{path.name}: expected headlines in each issue, found {len(heads)}")
        weekday = WEEKDAY_RE.search(text)
        if not weekday:
            raise SystemExit(f"{path.name}: missing the issue's own weekday line")
        month, day = date[5:7], date[8:10]
        issues.append(
            {
                "date": date,
                "weekday": weekday.group(2),
                "stamp": f"{int(month)}·{day}",
                "href": f"/p/{slug}.html",
                "title": f"X 日报 · {int(month)} 月 {int(day)} 日",
                "heads": heads,
                "count": len(heads),
                "audio": f"/uploads/{slug}.mp3" in text or "<audio" in text,
            }
        )
    issues.sort(key=lambda item: item["date"], reverse=True)
    return issues


def load_essays() -> list[dict]:
    pages = [ROOT / "index.html", ROOT / "page" / "2" / "index.html", ROOT / "page" / "3" / "index.html"]
    essays = []
    seen = set()
    for path in pages:
        text = path.read_text(encoding="utf-8", errors="replace")
        block = text.split('id="recent-posts"', 1)[-1].split('<nav id="pagination">', 1)[0]
        # After the first rebuild, essays live in the text list, not recent-post-item cards.
        if 'class="recent-post-item"' not in block and 'class="home-arow"' in text:
            block = text.split('id="home-essays"', 1)[-1].split(END, 1)[0]
            for row in re.findall(
                r'<li class="home-arow"><time datetime="([^"]+)">[^<]*</time>'
                r'<div class="home-main"><a class="home-title" href="([^"]+)">([^<]*)</a>'
                r'<p class="home-ex">([^<]*)</p></div>'
                r'(?:<a class="home-cat" href="([^"]*)">([^<]*)</a>)?</li>',
                block,
            ):
                date, href, title, excerpt, cat_href, cat = row
                if href in seen or "/x-daily-" in href:
                    continue
                seen.add(href)
                essays.append(
                    {
                        "href": href,
                        "title": html.unescape(title).strip(),
                        "date": date[:10],
                        "cat_href": cat_href,
                        "cat": cat,
                        "excerpt": html.unescape(excerpt).strip(),
                    }
                )
            continue
        for piece in block.split('<div class="recent-post-item">')[1:]:
            match = ITEM_RE.search(piece)
            if not match:
                continue
            href, title, datetime, _date_text, cat_href, cat, content = match.groups()
            if "/x-daily-" in href or href in seen:
                continue
            seen.add(href)
            label = html.unescape(cat).strip() if cat else ""
            label = label.strip("「」")
            essays.append(
                {
                    "href": href,
                    "title": html.unescape(title).strip(),
                    "date": datetime[:10],
                    "cat_href": cat_href or "",
                    "cat": label,
                    "excerpt": clean_text(content),
                }
            )
    if len(essays) < 10:
        raise SystemExit(f"expected the essay list to stay complete, found {len(essays)}")
    return essays


def render(dailies: list[dict], essays: list[dict]) -> str:
    latest = dailies[0]
    audio = " · 附朗读音频" if latest["audio"] else ""
    top = "\n".join(f"          <li>{html.escape(head)}</li>" for head in latest["heads"][:3])
    past_rows = []
    for issue in dailies[1:]:
        summary = " · ".join(issue["heads"][:2])
        count = f'{issue["count"]} 条'
        if issue["audio"]:
            count += ' · <span class="home-audio" role="img" aria-label="附朗读音频" title="附朗读音频">🎧</span>'
        past_rows.append(
            "      <li class=\"home-row\">"
            f'<time datetime="{issue["date"]}">{html.escape(issue["stamp"])}'
            f'<small>{html.escape(issue["weekday"])}</small></time>'
            '<div class="home-main">'
            f'<a class="home-title" href="{html.escape(issue["href"])}">{html.escape(issue["title"])}</a>'
            f'<p class="home-hl">{html.escape(summary)}</p>'
            "</div>"
            f'<span class="home-count">{count}</span>'
            "</li>"
        )
    essay_rows = []
    for post in essays:
        cat = ""
        if post["cat"] and post["cat_href"]:
            cat = (
                f'<a class="home-cat" href="{html.escape(post["cat_href"])}">'
                f'{html.escape(post["cat"])}</a>'
            )
        essay_rows.append(
            "      <li class=\"home-arow\">"
            f'<time datetime="{html.escape(post["date"])}">{html.escape(post["date"])}</time>'
            '<div class="home-main">'
            f'<a class="home-title" href="{html.escape(post["href"])}">{html.escape(post["title"])}</a>'
            f'<p class="home-ex">{html.escape(post["excerpt"])}</p>'
            "</div>"
            f"{cat}</li>"
        )
    return f"""{START}
<div class="recent-posts home-text nc" id="recent-posts">
  <div class="home-intro">
    <p class="home-intro-title">聆风的个人站点</p>
    <p class="home-intro-lead">技术、AI 与日常想法 · 每天一份 X 日报</p>
  </div>
  <h2 class="home-sec" id="home-latest"><span>X 日报 · 最新一期</span><a href="/tags/X-%E6%97%A5%E6%8A%A5/">全部 {len(dailies)} 期 →</a></h2>
  <article class="home-feature">
    <div class="home-kicker">X DAILY</div>
    <h3><a href="{html.escape(latest["href"])}">{html.escape(latest["title"])}</a></h3>
    <p class="home-feature-meta">{html.escape(latest["date"])} · {html.escape(latest["weekday"])} · {latest["count"]} 条{audio}</p>
    <ol>
{top}
    </ol>
  </article>
  <h2 class="home-sec"><span>往期 X 日报</span></h2>
  <ul class="home-list">
{chr(10).join(past_rows)}
  </ul>
  <h2 class="home-sec" id="home-essays"><span>文章与随笔</span><a href="/archives/">全部 →</a></h2>
  <ul class="home-list">
{chr(10).join(essay_rows)}
  </ul>
</div>
{END}"""


def patch_index(block: str) -> None:
    path = ROOT / "index.html"
    text = path.read_text(encoding="utf-8")
    css_hook = '<link rel="stylesheet" href="/css/custom.css">'
    if "/css/home-text-list.css" not in text:
        if css_hook not in text:
            raise SystemExit("index.html is missing the custom.css link")
        text = text.replace(css_hook, css_hook + FONT_LINKS, 1)
    if START in text and END in text:
        text = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda _m: block, text, count=1, flags=re.S)
    else:
        start = text.find('<div class="recent-posts nc" id="recent-posts">')
        end = text.find('<div class="aside-content" id="aside-content">')
        if start < 0 or end < 0 or start > end:
            raise SystemExit("could not find the homepage post list")
        text = text[:start] + block + text[end:]
    path.write_text(text, encoding="utf-8")


def patch_nav() -> int:
    changed = 0
    for path in ROOT.rglob("*.html"):
        if "x-daily-" in path.name:
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        count = text.count(NAV_OLD)
        if count == 0:
            if NAV_NEW not in text and "menus_items" in text:
                print(f"nav skipped (unrecognized markup): {path.relative_to(ROOT)}")
            continue
        path.write_text(text.replace(NAV_OLD, NAV_NEW), encoding="utf-8")
        changed += 1
    return changed


def main() -> None:
    dailies = load_dailies()
    essays = load_essays()
    patch_index(render(dailies, essays))
    nav_files = patch_nav()
    print(f"dailies={len(dailies)} latest={dailies[0]['date']} essays={len(essays)} nav_files={nav_files}")
    for issue in dailies:
        print(f"  {issue['date']} {issue['weekday']} {issue['count']:3d} {issue['heads'][0][:28]}")


if __name__ == "__main__":
    main()
