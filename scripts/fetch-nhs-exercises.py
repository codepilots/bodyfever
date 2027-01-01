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
    ("strength", "Strength exercises", "/live-well/exercise/strength-exercises/"),
    ("balance", "Balance exercises", "/live-well/exercise/balance-exercises/"),
    ("flexibility", "Flexibility exercises", "/live-well/exercise/flexibility-exercises/"),
    ("sitting", "Sitting exercises", "/live-well/exercise/sitting-exercises/"),
    ("videos", "Strength and Flex exercise plan: How-to videos", "/live-well/exercise/strength-and-flex-exercise-plan-how-to-videos/"),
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


def parse_page(kind, title, path, html):
    text = plain(html)
    reviewed = re.search(r"(?:Page|Media) last reviewed:\s*([^|]{3,40}?)(?:Next|Media review due)", text)
    due = re.search(r"(?:Next|Media) review due:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})", text)

    headings = [plain(h) for h in re.findall(r"<h2[^>]*>(.*?)</h2>", html, re.S)]
    exercises = []
    for h in headings:
        if not h or SKIP_HEADINGS.match(h):
            continue
        name = re.sub(r"^Video:\s*NHS Strength and flexibility\s*-\s*", "", h).strip()
        name = name[:1].upper() + name[1:] if name and name[0].islower() else name
        exercises.append({"id": slug(name), "name": name, "url": BASE + path})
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
    for i, (kind, title, path) in enumerate(PAGES):
        if i:
            time.sleep(DELAY_S)
        html = fetch(BASE + path)
        pages.append(parse_page(kind, title, path, html))
        print(f"{kind}: {len(pages[-1]['exercises'])} entries, reviewed {pages[-1]['reviewed']}, due {pages[-1]['reviewDue']}")

    out = {
        "source": "NHS Live Well — Exercise",
        "sourceUrl": BASE + "/live-well/exercise/",
        "licence": "Open Government Licence v3.0",
        "licenceUrl": "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",
        "attribution": "Contains public sector information licensed under the Open Government Licence v3.0.",
        "fetched": dt.date.today().isoformat(),
        "note": "Exercise names and links only — no NHS text is copied. For how to do each exercise, link to the NHS page.",
        "pages": pages,
    }
    dest = pathlib.Path(__file__).resolve().parent.parent / "data" / "nhs-exercises.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, indent=2) + "\n")
    print("wrote", dest)


if __name__ == "__main__":
    main()
