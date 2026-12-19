"""מעדכן את articles.json מעמוד הכותבת של מיכל לוי בפוליסה.

רץ פעם ביום ב-GitHub Actions. מוסיף מאמרים חדשים בלבד:
מאמרים קיימים, והתקצירים שנכתבו להם ידנית, לא משתנים ולא נמחקים.
אם פוליסה לא זמינה, הקובץ נשאר כמו שהוא והריצה מסתיימת בשגיאה.
"""
import email.utils
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

FEED_URL = "https://polisa.news/author/michalevi/feed/"
ARTICLES = Path(__file__).resolve().parent.parent / "articles.json"
UA = "Mozilla/5.0 (compatible; shift-ml.co.il articles updater)"
SUMMARY_MAX = 160


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml;q=0.9, */*;q=0.8"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()


def clean_text(s):
    s = re.sub(r"<[^>]+>", " ", s or "")
    s = html.unescape(s)
    s = re.sub(r"The post .*? appeared first on .*$", "", s, flags=re.S)
    s = re.sub(r"\[(…|&hellip;|\.\.\.)\]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def make_summary(text):
    text = clean_text(text)
    if len(text) <= SUMMARY_MAX:
        return text
    cut = text[:SUMMARY_MAX]
    # לסיים בסוף משפט אם יש כזה, אחרת בסוף מילה
    m = re.search(r"^(.{60,}[.!?])\s", cut)
    if m:
        return m.group(1)
    return cut.rsplit(" ", 1)[0] + "…"


def page_description(url):
    """התקציר שהעורכים בפוליסה כתבו למאמר (og:description), אם יש."""
    try:
        page = fetch(url).decode("utf-8", "replace")
    except Exception:  # noqa: BLE001
        return ""
    m = re.search(r'<meta[^>]+property="og:description"[^>]+content="([^"]*)"', page) or \
        re.search(r'<meta[^>]+name="description"[^>]+content="([^"]*)"', page)
    if not m:
        return ""
    # פוליסה מפרידה בין חלקי הכותרת המשנית בכוכבית
    return html.unescape(m.group(1)).split(" * ")[0].strip()


def norm_link(u):
    return (u or "").strip().lower().rstrip("/")


def parse_feed(data):
    root = ET.fromstring(data)
    items = []
    for it in root.iter("item"):
        title = re.sub(r"\s*\|\s*מיכל לוי\s*$", "", clean_text(it.findtext("title")))
        link = (it.findtext("link") or "").strip()
        pub = it.findtext("pubDate")
        if not (title and link and pub):
            continue
        date = email.utils.parsedate_to_datetime(pub).strftime("%Y-%m-%d")
        items.append({"date": date, "title": title, "excerpt": it.findtext("description"), "link": link})
    return items


def main():
    current = json.loads(ARTICLES.read_text(encoding="utf-8"))
    try:
        found = parse_feed(fetch(FEED_URL))
    except Exception as e:  # noqa: BLE001
        print(f"פוליסה לא זמינה כרגע, articles.json לא שונה: {e}")
        return 1
    if not found:
        print("לא נמצאו מאמרים בפיד, articles.json לא שונה.")
        return 1

    known = {norm_link(a.get("link")) for a in current}
    new = [a for a in found if norm_link(a["link"]) not in known]
    for a in new:
        excerpt = a.pop("excerpt")
        a["summary"] = make_summary(page_description(a["link"]) or
                                    ("" if "להמשיך לקרוא" in clean_text(excerpt)[:40] else excerpt))
    new = [{k: a[k] for k in ("date", "title", "summary", "link")} for a in new]
    if not new:
        print(f"אין מאמרים חדשים ({len(found)} בפיד, {len(current)} באתר).")
        return 0

    merged = sorted(current + new, key=lambda a: a.get("date", ""), reverse=True)
    ARTICLES.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for a in new:
        print(f"נוסף: {a['date']} {a['title']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
