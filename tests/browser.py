"""Run after npm run check. Uses only the locally built dist/ tree."""
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import fitz
from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory="dist"))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_port}"
errors = []


def visit(route):
    page.goto(origin + route, wait_until="domcontentloaded")


def download(selector="#btn-download-pdf"):
    with page.expect_download() as event:
        page.click(selector)
    with fitz.open(stream=event.value.path().read_bytes(), filetype="pdf") as pdf:
        assert pdf.page_count > 0
        return pdf.page_count, pdf[0].get_drawings()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    page.set_default_timeout(10000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin + "/") else route.abort())
    visit("/floor-plan-graph-paper/")
    for ratio, width in [("48", 540), ("96", 270)]:
        page.select_option("#ctl-floor-scale", ratio)
        _, paths = download()
        assert any(abs(p["rect"].width - width) < 0.01 and p["rect"].height > 100 for p in paths)
    page.select_option("#ctl-room-unit", "m")
    assert float(page.input_value("#ctl-room-w")) == 9.144
    assert float(page.input_value("#ctl-room-l")) == 6.096
    assert page.input_value("#ctl-floor-scale") == "96"
    page.select_option("#ctl-room-unit", "ft")
    assert page.input_value("#ctl-room-w") == "30"
    page.select_option("#ctl-room-unit", "m")
    # Deliberately choose a new scale and grid for the tiling scenario.
    page.select_option("#ctl-floor-scale", "50")
    page.select_option("#ctl-unit", "mm")
    page.fill("#ctl-room-w", "19")
    page.fill("#ctl-room-l", "9")
    page.fill("#ctl-spacing", "1")
    page.check("#ctl-tiled-enabled")
    count, paths = download()
    assert count == 2 and "R1-C2" in page.inner_text("#tile-map")
    xs = sorted(p["rect"].x0 for p in paths if p["rect"].height > 500 and p["rect"].width < 0.1)
    assert abs(xs[5] - xs[4] - 72/25.4) < 0.001
    page.fill("#ctl-room-w", "500")
    page.fill("#ctl-room-l", "500")
    page.select_option("#ctl-floor-scale", "20")
    assert page.is_disabled("#btn-download-pdf")
    assert "Recommended" not in page.inner_text("#floor-fit-status")
    visit("/")
    page.select_option("#ctl-paper-size", "a4")
    page.select_option("#ctl-unit", "mm")
    page.click("summary:has-text('Margins')")
    page.fill("#ctl-margin", "10")
    for pitch in (1, 2, 5):
        page.fill("#ctl-spacing", str(pitch))
        before = page.inner_text("#metric-summary").split("grid")[0]
        page.select_option("#ctl-unit", "in")
        assert page.inner_text("#metric-summary").split("grid")[0] == before
        page.select_option("#ctl-unit", "mm")
        assert float(page.input_value("#ctl-spacing")) == pitch
    expect(page.locator("#metric-summary")).to_contain_text("38 × 55")
    _, lines = download()
    assert len([p for p in lines if p["rect"].height > 700 and p["rect"].width < 0.1]) == 39
    page.fill("#ctl-page-count", "100")
    page.click("#btn-download-pdf")
    def unexpected(_):
        errors.append("cancelled export downloaded")
    page.on("download", unexpected)
    expect(page.locator("#cancel-pdf")).to_be_in_viewport()
    page.click("#cancel-pdf")
    expect(page.locator("#pdf-job")).to_be_hidden()
    page.remove_listener("download", unexpected)
    page.click("summary:has-text('Favorites')")
    page.click("#favorite")
    expect(page.locator("#saved-paper-list")).to_contain_text("100p")
    page.fill("#ctl-page-count", "1")
    page.click("#saved-paper-list button")
    assert page.input_value("#ctl-page-count") == "100"
    print("Scale, tiling, limits, cancellation and favorites passed")

    visit("/virtual-graph-paper/")
    status = page.locator("#cv-save-status")
    expect(status).to_contain_text("Saved locally")
    page.fill("#cv-project-name", "Test sketch")
    page.click("#virtual-grid-canvas")
    expect(status).to_contain_text("Saved locally")
    page.reload()
    expect(status).to_contain_text("Loaded")
    assert page.input_value("#cv-project-name") == "Test sketch"
    expect(page.locator("#cv-history-label")).to_contain_text("Undo: 1")
    page.click("#btn-undo")
    expect(status).to_contain_text("Saved locally")
    page.once("dialog", lambda d: d.accept())
    page.click('[title="Delete project"]')
    page.click("#recover-project")
    expect(page.locator("#cv-project-list")).to_contain_text("Test sketch")
    page.click('#cv-project-list button:has-text("Test sketch")')
    page.context.grant_permissions(["clipboard-read","clipboard-write"])
    page.click("#btn-copy-hash")
    page.wait_for_function("async () => (await navigator.clipboard.readText()).includes('#canvas=')")
    shared = page.evaluate("navigator.clipboard.readText()")
    assert "#" not in page.url
    page.fill("#cv-project-name", "Recent draft")
    expect(page.locator("#cv-project-list")).to_contain_text("Recent draft")
    page.reload()
    expect(status).to_contain_text("Loaded")
    expect(page.locator("#cv-project-name")).to_have_value("Recent draft")
    page.goto(shared)
    expect(page.locator("#cv-project-name")).to_have_value("Test sketch")
    page.wait_for_function("!location.hash")
    count = page.locator('[title="Delete project"]').count()
    page.reload()
    expect(status).to_contain_text("Loaded")
    expect(page.locator('[title="Delete project"]')).to_have_count(count)
    print("Persistence, undo, sharing and recovery passed")

    page.set_viewport_size({"width": 360, "height": 800})
    downloads = 0
    routes = sorted(Path("dist").rglob("index.html"))
    assert len(routes) == 36
    for path in routes:
        route = "/" + path.relative_to("dist").as_posix()[:-10]
        visit(route)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), route
        if route == "/graph-paper/5mm/":
            with fitz.open(stream=page.pdf(prefer_css_page_size=True), filetype="pdf") as doc:
                assert len(doc) == 1 and not doc[0].get_text().strip(), (len(doc), doc[0].get_text())
                lines = sorted(p["rect"].x0 for p in doc[0].get_drawings() if p["rect"].height > 500 and p["rect"].width < 1)
                assert len(lines) > 20 and abs((lines[20] - lines[0]) * 25.4 / 72 - 100) < 0.5, (len(lines), doc[0].rect, lines[:5], lines[18:22])
        for selector in ["#btn-download-pdf", "#btn-export-pdf", "#btn-download-cal-pdf"]:
            if page.locator(selector).count():
                download(selector)
                downloads += 1
    assert downloads == 32, downloads
    page.add_init_script("Object.defineProperty(window, 'indexedDB', { get: () => undefined })")
    visit("/virtual-graph-paper/")
    page.fill("#cv-project-name", "Unstored")
    expect(status).to_contain_text("Not saved")
    expect(page.locator("#retry-save")).to_be_visible()
    assert not errors, errors
    print("36 mobile routes, 32 PDFs, print scale and unavailable storage passed")
    browser.close()
server.shutdown()

if os.getenv("GITHUB_EVENT_NAME") == "schedule":
    from production import check
    check()
