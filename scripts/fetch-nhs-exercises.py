#!/usr/bin/env python3
"""Fetch the NHS Live Well exercise pages and write a small, names-and-links-only
JSON list to data/nhs-exercises.json.

Why a script: the NHS Website Content API (api.nhs.uk) returns the same pages as
JSON but needs a free subscription key. The pages are public, OGL v3.0 licensed,
server-rendered HTML and robots.txt allows /live-well/, so we read the handful of
pages directly, politely (one request at a time, 1.5 s apart) and copy only
exercise names + links, not NHS text. Guidance is linked out to the NHS page.

Usage: python3 scripts/fetch-nhs-exercises.py
"""

import datetime as dt
import json
import pathlib
import re
import time
import urllib.request

BASE = "https://www.nhs.uk"
PAGES = [
    ("strength", "Strength exercises", "/live-well/exercise/strength-exercises/", "headings"),
    ("balance", "Balance exercises", "/live-well/exercise/balance-exercises/", "headings"),
    ("flexibility", "Flexibility exercises", "/live-well/exercise/flexibility-exercises/", "headings"),
    ("sitting", "Sitting exercises", "/live-well/exercise/sitting-exercises/", "headings"),
    ("warmup", "How to warm up before exercising", "/live-well/exercise/how-to-warm-up-before-exercising/", "headings"),
    ("stretch", "How to stretch after exercising", "/live-well/exercise/how-to-stretch-after-exercising/", "headings"),
    ("videos", "Strength and Flex exercise plan: How-to videos", "/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/", "headings"),
    ("aerobic-videos", "Aerobic exercise videos", "/live-well/exercise/aerobic-exercises/", "cards"),
    ("strength-videos", "Strength and resistance exercise videos", "/live-well/exercise/strength-and-resistance/", "cards"),
]
UA = "bodyfever/0.1 (hackathon exercise list; polite single fetcher)"
DELAY_S = 1.5
SKIP_HEADINGS = re.compile(r"^(more in|support links|page last reviewed|related|share)", re.I)
DATE_RE = re.compile(r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})")


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def plain(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html)).strip()


def iso_date(text):
    m = DATE_RE.search(text or "")
    if not m:
        return None
    try:
        return dt.datetime.strptime(f"{m.group(1)} {m.group(2)} {m.group(3)}", "%d %B %Y").date().isoformat()
    except ValueError:
        return None


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def parse_page(kind, title, path, mode, html):
    text = plain(html)
    reviewed = re.search(r"(?:Page|Media) last reviewed:\s*([^|]{3,40}?)(?:Next|Media review due)", text)
    due = re.search(r"(?:Next|Media) review due:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})", text)

    exercises = []
    if mode == "cards":
        # Video listing pages: one card link per video under this page's path.
        for href, raw in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', html, re.S):
            name = plain(raw)
            if not name or "live-well" not in href:
                continue
            m = re.search(r"/live-well/exercise/[^/]+/([^/#?]+)/?$", href)
            if not m or m.group(1) in ("", "about-our-videos"):
                continue
            url = href if href.startswith("http") else BASE + href
            if "/live-well/" not in url:
                continue
            # only child pages of this listing
            if f"/{path.strip('/').split('/')[-1]}/" not in url.rstrip("/") + "/":
                continue
            exercises.append({"id": slug(name), "name": name, "url": url})
        # de-dupe by id keeping order
        seen, uniq = set(), []
        for e in exercises:
            if e["id"] not in seen:
                seen.add(e["id"])
                uniq.append(e)
        exercises = uniq
    else:
        headings = [plain(h) for h in re.findall(r"<h2[^>]*>(.*?)</h2>", html, re.S)]
        for h in headings:
            if not h or SKIP_HEADINGS.match(h):
                continue
            if h.startswith("Video:") and kind != "videos":
                continue  # e.g. the warm-up page's embedded video heading
            h = re.sub(r"^Video:\s*NHS Strength and flexibility\s*-\s*", "", h).strip()
            # "March on the spot: keep going for 3 minutes" -> name + short dose
            m = re.match(r"^(.+?)\s*[:\u2013\u2014]\s*(.+)$", h)
            name, detail = (m.group(1).strip(), m.group(2).strip()) if m else (h, None)
            name = name[:1].upper() + name[1:] if name and name[0].islower() else name
            entry = {"id": slug(name), "name": name, "url": BASE + path}
            if detail:
                entry["detail"] = detail[:80]
            exercises.append(entry)
    return {
        "id": kind,
        "title": title,
        "url": BASE + path,
        "reviewed": iso_date(reviewed.group(1)) if reviewed else None,
        "reviewDue": iso_date(due.group(1)) if due else None,
        "exercises": exercises,
    }


def main():
    pages = []
    for i, (kind, title, path, mode) in enumerate(PAGES):
        if i:
            time.sleep(DELAY_S)
        html = fetch(BASE + path)
        pages.append(parse_page(kind, title, path, mode, html))
        print(f"{kind}: {len(pages[-1]['exercises'])} entries, reviewed {pages[-1]['reviewed']}, due {pages[-1]['reviewDue']}")

    out = {
        "source": "NHS Live Well — Exercise",
        "sourceUrl": BASE + "/live-well/exercise/",
        "licence": "Open Government Licence v3.0",
        "licenceUrl": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
        "attribution": "Contains public sector information licensed under the Open Government Licence v3.0.",
        "fetched": dt.date.today().isoformat(),
        "note": "Exercise names, links and short dose phrases only — no NHS instructions are copied. For how to do each exercise, link to the NHS page.",
        "pages": pages,
    }
    dest = pathlib.Path(__file__).resolve().parent.parent / "data" / "nhs-exercises.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, indent=2) + "\n")
    print("wrote", dest)


if __name__ == "__main__":
    main()
