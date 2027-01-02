"""Public, read-only production checks for the monthly workflow."""
import re
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

site = "https://printablepaperpdf.com"
curl = ["curl", "-sS", "--retry", "2", "--max-time", "25"]


def fetch(path):
    with TemporaryDirectory() as tmp:
        body = Path(tmp, "body")
        headers = check_output(curl + ["-D", "-", "-o", str(body), "-w", "%{http_code}", site + path], text=True)
        assert headers.endswith("200"), (path, headers[-3:])
        assert not re.search(r"^x-robots-tag:.*noindex", headers, re.I | re.M)
        return body.read_text()


def locations(xml):
    return sorted(n.text for n in ElementTree.fromstring(xml).iter() if n.tag.endswith("}loc"))


def check():
    path = "/graph-paper/5mm/"
    result = check_output(curl + ["-o", "/dev/null", "-w", "%{http_code} %{redirect_url}",
                                  "https://www.printablepaperpdf.com" + path], text=True)
    assert result in [f"{code} {site}{path}" for code in (301, 308)], result
    robots = RobotFileParser()
    robots.parse(fetch("/robots.txt").splitlines())
    for name in ("sitemap.xml", "image-sitemap.xml"):
        assert site + "/" + name in (robots.site_maps() or [])
        urls = locations(fetch("/" + name))
        assert urls == locations(Path("public", name).read_text()), name
        assert all(robots.can_fetch("Googlebot", url) for url in urls)
    for route in ("/", path, "/virtual-graph-paper/", "/floor-plan-graph-paper/"):
        html = fetch(route)
        assert not re.search(r'<meta[^>]+noindex', html, re.I), route
        assert f'rel="canonical" href="{site}{route}"' in html, route
    print("Production redirects, indexing directives, robots and both sitemaps passed")


if __name__ == "__main__":
    check()
