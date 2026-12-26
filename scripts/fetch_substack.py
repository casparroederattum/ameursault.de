"""Read my Substack RSS feed and write the latest articles to posts.json.

Why a script: browsers may not read Substack's feed directly (CORS), so a GitHub
Action runs this every hour and the page just reads the small posts.json file.
Only the Python standard library is used, so there is nothing to install.

Try it with another feed or a local file:  python3 scripts/fetch_substack.py FEED OUT.json
"""

import html
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

FEED_URL = "https://casparroeder.substack.com/feed"
OUT = Path(__file__).resolve().parent.parent / "posts.json"
MAX_POSTS = 5
MAX_SUBTITLE = 200  # without a subtitle Substack may send the start of the article instead


def fetch(source):
    if not source.startswith("https://"):
        return Path(source).read_bytes()
    req = urllib.request.Request(source, headers={"User-Agent": "rss-reader/1.0"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()


def plain(text):
    """No tags, no entities, no line breaks."""
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    return " ".join(text.split())


def shorten(text):
    if len(text) <= MAX_SUBTITLE:
        return text
    return text[:MAX_SUBTITLE].rsplit(" ", 1)[0].rstrip(" ,.;:") + "…"


def parse(xml_bytes):
    """Turn RSS bytes into [{title, subtitle, link, date}], newest first. Raises if it isn't RSS."""
    root = ET.fromstring(xml_bytes)
    if root.tag != "rss" or root.find("channel") is None:
        raise ValueError("not an RSS feed")
    posts = []
    for item in root.iter("item"):
        title = plain(item.findtext("title"))
        link = (item.findtext("link") or "").strip().split("?")[0]  # no tracking parameters
        if not title or not link.startswith("https://"):
            continue
        try:
            when = parsedate_to_datetime(item.findtext("pubDate") or "")
            if when.tzinfo is None:
                when = when.replace(tzinfo=timezone.utc)
        except (TypeError, ValueError):
            when = None
        posts.append((when or datetime.min.replace(tzinfo=timezone.utc), {
            "title": title,
            "subtitle": shorten(plain(item.findtext("description"))),
            "link": link,
            "date": when.date().isoformat() if when else "",
        }))
    posts.sort(key=lambda p: p[0], reverse=True)
    return [post for _, post in posts[:MAX_POSTS]]


def main():
    source = sys.argv[1] if len(sys.argv) > 1 else FEED_URL
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else OUT
    try:
        posts = parse(fetch(source))
    except Exception as err:
        # Substack often turns GitHub's servers away (403). Not a reason to fail: the old
        # list stays as it is and the next run tries again.
        why = f"HTTP {err.code}" if isinstance(err, urllib.error.HTTPError) else f"{err.__class__.__name__}: {err}"
        print(f"::warning::Could not read the Substack feed ({why}). posts.json stays as it is.")
        return 0

    out.write_text(json.dumps(posts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(posts)} posts to {out.name}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
