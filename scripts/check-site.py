"""Audit a Hugo production build without contacting the live site or analytics."""
import json
import re
import sys
from collections import Counter, defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree as XML


def css_urls(css):
    return re.findall(r"""url\(\s*["']?([^"'()]+?)["']?\s*\)""", css)


class Document(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.ids = set()
        self.links = []
        self.meta = {}
        self.title = ""
        self.h1s = 0
        self.canonicals = []
        self.schema = []
        self.capture = None
        self.redirect = False
        self.ctas = Counter()
        self.analytics = 0
        self.in_services = False
        self.feed(path.read_text())
        self.close()

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "nav":
            self.in_services = "service-links" in attrs.get("class", "").split()
        if "id" in attrs:
            check(attrs["id"] not in self.ids, self.path, "duplicate id", attrs["id"])
            self.ids.add(attrs["id"])
        if tag == "meta":
            name = attrs.get("name") or attrs.get("property")
            self.redirect |= attrs.get("http-equiv", "").lower() == "refresh"
            if name:
                self.meta[name] = attrs.get("content", "")
        elif tag == "title" and not self.title:
            self.capture = "title"
        elif tag == "h1":
            self.h1s += 1
        elif tag == "link" and attrs.get("rel") == "canonical":
            self.canonicals.append(attrs["href"])
        elif tag == "script" and attrs.get("type") == "application/ld+json":
            self.capture = "schema"
        elif tag == "script" and attrs.get("data-id") == "umami-script":
            self.analytics += 1
        elif tag == "style":
            self.capture = "style"
        elif tag == "img":
            check("alt" in attrs, self.path, "missing image alt", attrs.get("src"))
            for candidate in attrs.get("srcset", "").split(","):
                if candidate.strip():
                    self.links.append(candidate.split()[0])
        if tag in {"a", "img", "link", "script", "source"}:
            self.links.extend(attrs[k] for k in ("href", "src", "data-src", "data-zoom-src") if k in attrs)
        if "data-event" in attrs and (self.in_services or attrs["data-event"] == "qq_join_click"):
            self.ctas[attrs["data-event"]] += 1
        if "data-qq-open" in attrs:
            self.ctas["qq_open"] += 1

    def handle_data(self, data):
        if self.capture == "title":
            self.title += data
        if self.capture == "schema":
            self.schema.append(json.loads(data))
        if self.capture == "style":
            self.links.extend(css_urls(data))

    def handle_endtag(self, tag):
        if tag == "nav":
            self.in_services = False
        if tag in {"title", "script", "style"}:
            self.capture = None


def check(condition, path, *message):
    if not condition:
        errors.append(f"{path.relative_to(root)}: " + " ".join(map(str, message)))


def local_file(url):
    parsed = urlsplit(url)
    if parsed.netloc != home.netloc:
        return None
    target = root / unquote(parsed.path).lstrip("/")
    return target / "index.html" if target.is_dir() else target


def sitemap(file):
    return {entry.text for entry in XML.parse(file).findall(".//{*}loc")}


root = Path(sys.argv[1] if len(sys.argv) > 1 else "public").resolve()
errors = []
robots = (root / "robots.txt").read_text()
urls = sitemap(root / "sitemap.xml")
home = urlsplit(min(urls, key=len))
base = home.geturl()
check(home.scheme == "https", root, "expected https base URL")
check("Allow: /" in robots and "Sitemap: " + base + "sitemap.xml" in robots, root, "robots.txt")
if len(sys.argv) > 2:
    previous = sitemap(Path(sys.argv[2]))
    check(not previous - urls, root, "missing earlier sitemap URLs", sorted(previous - urls))
for xml in root.rglob("*.xml"):
    XML.parse(xml)

for css in (root / "css").rglob("*.css"):
    for link in css_urls(css.read_text()):
        target = local_file(urljoin(urljoin(base, css.relative_to(root).as_posix()), link))
        if target:
            check(target.is_file(), css, "missing CSS asset", link)
manifest = root / "site.webmanifest"
for icon in json.loads(manifest.read_text())["icons"]:
    target = local_file(urljoin(base, icon["src"]))
    check(target and target.is_file(), manifest, "missing app icon", icon["src"])

documents = {path: Document(path) for path in root.rglob("*.html")}
for url in urls:
    target = local_file(url)
    check(target in documents, root, "unknown sitemap URL", url)
    if target in documents:
        page = documents[target]
        check("noindex" not in page.meta.get("robots", ""), target, "noindex in sitemap")
        check(page.canonicals == [url], target, "sitemap/canonical mismatch")

titles, descriptions = defaultdict(list), defaultdict(list)
articles = set()
link_count = 0
for path, doc in documents.items():
    if doc.redirect:
        continue
    rel = path.relative_to(root).as_posix().removesuffix("index.html")
    expected = urljoin(base, rel)
    check(doc.title.strip() and doc.meta.get("description"), path, "missing title or description")
    check(doc.h1s == 1, path, "h1 count", doc.h1s)
    check(doc.analytics <= 1, path, "duplicate analytics script")
    if rel != "404.html":
        canonical = next(iter(doc.canonicals), "")
        check([unquote(v) for v in doc.canonicals] == [expected], path, "canonical mismatch", doc.canonicals)
        check(unquote(doc.meta.get("og:url", "")) == expected, path, "wrong og:url")
        image = local_file(doc.meta.get("og:image", ""))
        check(image and image.is_file(), path, "missing social image")
        check(doc.schema and unquote(doc.schema[0].get("url", "")) == expected, path, "wrong schema URL")
        if "noindex" not in doc.meta.get("robots", ""):
            titles[doc.title].append(rel)
            descriptions[doc.meta["description"]].append(rel)
            if "/page/" not in expected:
                check(canonical in urls, path, "missing from sitemap")
        if doc.schema and doc.schema[0].get("@type") == "BlogPosting":
            articles.add(expected)
            check(all(doc.schema[0].get(k) for k in ("headline", "datePublished", "dateModified", "image", "author")), path, "incomplete article metadata")
            check(any(o.get("@type") == "BreadcrumbList" for o in doc.schema), path, "missing breadcrumb")
        if canonical in urls or doc.ctas["qq_open"]:
            for event in ("relay_click", "shop_click", "qq_open", "qq_join_click"):
                check(doc.ctas[event] == 1, path, event, "count", doc.ctas[event])
    else:
        check("noindex" in doc.meta["robots"], path, "404 should not be indexed")
    for link in doc.links:
        resolved = urljoin(expected, link)
        target = local_file(resolved)
        if not target:
            continue
        link_count += 1
        check(target.is_file(), path, "broken link", link)
        fragment = unquote(urlsplit(resolved).fragment)
        if fragment and target in documents:
            check(fragment in documents[target].ids, path, "missing anchor", link)
for field in (titles, descriptions):
    for value, pages in field.items():
        check(len(pages) == 1, root, "duplicate metadata on", pages)
search = json.loads((root / "index.json").read_text())
search_urls = {unquote(urljoin(base, row["permalink"])) for row in search}
check(articles and articles <= search_urls, root, "articles missing from search", articles - search_urls)
check(len(search_urls) == len(search), root, "duplicate search results")
for url in search_urls:
    check(local_file(url) in documents, root, "invalid search result", url)
feed = XML.parse(root / "index.xml")
items = [unquote(item.text) for item in feed.findall("./channel/item/link")]
check(items and set(items) <= articles, root, "invalid site RSS links")
check(len(items) == len(set(items)), root, "duplicate site RSS links")
print(f"{len(articles)} articles | {len(urls)} sitemap URLs | {len(search_urls)} search results | {link_count} internal references")
if errors:
    print("\n".join(errors[:35]))
    sys.exit(f"{len(errors)} checks failed")
print("OK")
