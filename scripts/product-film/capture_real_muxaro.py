import os
import time
from playwright.sync_api import sync_playwright

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
ASSETS = os.path.join(SCRATCH, "assets")
CAPTURES = os.path.join(SCRATCH, "captures")
os.makedirs(CAPTURES, exist_ok=True)

CURSOR_JS = """
(() => {
  if (document.getElementById('__mx_cursor')) return;
  const el = document.createElement('div');
  el.id = '__mx_cursor';
  el.style.cssText = 'position:fixed;left:-60px;top:-60px;width:24px;height:24px;pointer-events:none;z-index:2147483647;transform:translate(-2px,-2px);transition:transform 90ms cubic-bezier(0.22,1,0.36,1);';
  el.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4.5 2.5L19.5 11.5L12.2 13.6L9.1 20.5L4.5 2.5Z" fill="#1A1612" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(el);
  window.__moveCursor = (x, y) => {
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  };
  window.__clickPulse = () => {
    el.style.transform = 'translate(-2px,-2px) scale(0.84)';
    setTimeout(() => { el.style.transform = 'translate(-2px,-2px) scale(1)'; }, 130);
  };
})();
"""

def smooth_move(page, x0, y0, x1, y1, steps=24, delay_ms=16):
    page.evaluate(CURSOR_JS)
    for i in range(1, steps + 1):
        t = i / steps
        # easeInOutCubic
        e = 4 * t * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 3) / 2
        x = x0 + (x1 - x0) * e
        y = y0 + (y1 - y0) * e
        page.mouse.move(x, y)
        page.evaluate(f"window.__moveCursor && window.__moveCursor({x:.1f}, {y:.1f})")
        page.wait_for_timeout(delay_ms)

def move_and_click(page, locator, cur_pos, wait_after=350):
    box = locator.bounding_box()
    if not box:
        locator.click()
        return cur_pos
    tx = box["x"] + box["width"] * 0.5
    ty = box["y"] + box["height"] * 0.5
    smooth_move(page, cur_pos[0], cur_pos[1], tx, ty, steps=22, delay_ms=16)
    page.evaluate("window.__clickPulse && window.__clickPulse()")
    page.mouse.click(tx, ty)
    page.wait_for_timeout(wait_after)
    return (tx, ty)

def smooth_scroll(page, delta_y, steps=35, delay_ms=20):
    for i in range(steps):
        t = (i + 1) / steps
        # subtle bell curve scroll velocity
        w = (1 - abs(2 * t - 1)) * 1.5 + 0.25
        page.mouse.wheel(0, (delta_y / steps) * w * 1.15)
        page.wait_for_timeout(delay_ms)

def dismiss_consent_via_storage(context):
    page = context.new_page()
    page.goto("https://muxaro.vercel.app/", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    btn = page.locator("button:has-text('Essential only')")
    if btn.count() > 0:
        btn.first.click()
        page.wait_for_timeout(400)
    state = context.storage_state()
    page.close()
    return state

def save_4k_plate(browser, storage_state, url, filename, setup_fn=None):
    ctx = browser.new_context(
        viewport={"width": 1600, "height": 900},
        device_scale_factor=2.4,
        storage_state=storage_state,
    )
    page = ctx.new_page()
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_load_state("networkidle", timeout=15000)
    page.wait_for_timeout(800)
    if setup_fn:
        setup_fn(page)
    out = os.path.join(CAPTURES, filename)
    page.screenshot(path=out, type="png")
    print(f"Saved 4K plate: {filename}")
    ctx.close()

def record_clip(browser, storage_state, name, run_fn):
    vid_dir = os.path.join(CAPTURES, f"raw_{name}")
    os.makedirs(vid_dir, exist_ok=True)
    ctx = browser.new_context(
        viewport={"width": 1600, "height": 900},
        record_video_dir=vid_dir,
        record_video_size={"width": 1600, "height": 900},
        storage_state=storage_state,
        accept_downloads=True,
    )
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    try:
        run_fn(page)
    finally:
        vid = page.video
        ctx.close()
        if vid:
            dst = os.path.join(CAPTURES, f"{name}.webm")
            if os.path.exists(dst):
                os.remove(dst)
            os.replace(vid.path(), dst)
            print(f"Saved video clip: {name}.webm (errors={len(errors)})")

def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        base_ctx = browser.new_context(viewport={"width": 1600, "height": 900})
        storage = dismiss_consent_via_storage(base_ctx)
        base_ctx.close()

        # 1. Homepage live recording + 4K plates
        def run_home(page):
            page.goto("https://muxaro.vercel.app/", wait_until="networkidle")
            page.evaluate(CURSOR_JS)
            page.wait_for_timeout(900)
            pos = (800, 480)
            # Hover Supported services -> click
            sup = page.locator("button:has-text('Supported services')").first
            pos = move_and_click(page, sup, pos, wait_after=900)
            page.keyboard.press("Escape")
            page.wait_for_timeout(400)
            # Scroll smoothly to Quick Studio Box
            page.evaluate("window.scrollTo({top: 660, behavior: 'smooth'})")
            page.wait_for_timeout(1200)
            search_inp = page.locator("input[placeholder*='Search all']").first
            pos = move_and_click(page, search_inp, pos, wait_after=300)
            search_inp.type("video", delay=75)
            page.wait_for_timeout(1100)
            # Scroll to Interactive Studios
            page.evaluate("window.scrollTo({top: 1450, behavior: 'smooth'})")
            page.wait_for_timeout(1500)
            # Scroll to Privacy Architecture
            page.evaluate("window.scrollTo({top: 2550, behavior: 'smooth'})")
            page.wait_for_timeout(1200)

        record_clip(browser, storage, "home", run_home)
        save_4k_plate(browser, storage, "https://muxaro.vercel.app/", "plate_home_hero.png")
        save_4k_plate(
            browser, storage, "https://muxaro.vercel.app/", "plate_home_studio_box.png",
            lambda pg: (pg.evaluate("window.scrollTo(0, 680)"), pg.wait_for_timeout(700))
        )
        save_4k_plate(
            browser, storage, "https://muxaro.vercel.app/", "plate_home_privacy.png",
            lambda pg: (pg.evaluate("window.scrollTo(0, 2600)"), pg.wait_for_timeout(800))
        )

        # 2. Video Studio live recording (Compressor + Trimmer real run)
        def run_video(page):
            page.goto("https://muxaro.vercel.app/tools/video-trimmer", wait_until="networkidle")
            page.evaluate(CURSOR_JS)
            page.wait_for_timeout(700)
            page.locator("input[type='file']").first.set_input_files(os.path.join(ASSETS, "sample_clip.mp4"))
            page.wait_for_timeout(1800)
            pos = (520, 460)
            end_inp = page.locator("input[value='00:00:08'], input[placeholder*='00:00']").last
            if end_inp.count() > 0:
                pos = move_and_click(page, end_inp, pos, wait_after=250)
                end_inp.fill("00:00:04")
                page.wait_for_timeout(400)
            trim_btn = page.locator("button:has-text('Trim & Export Clip')").first
            pos = move_and_click(page, trim_btn, pos, wait_after=500)
            # Wait for real FFmpeg.wasm processing completion
            for sec in range(45):
                txt = page.locator("main").inner_text()
                if "Download" in txt and ("Saved" in txt or "Local" in txt or "MB" in txt or "ms" in txt):
                    if page.locator("a[download], button:has-text('Download')").count() > 0:
                        break
                page.wait_for_timeout(1000)
            page.wait_for_timeout(1600)

        record_clip(browser, storage, "video_trim", run_video)
        save_4k_plate(
            browser, storage, "https://muxaro.vercel.app/tools/video-compressor", "plate_video_compressor.png",
            lambda pg: (
                pg.locator("input[type='file']").first.set_input_files(os.path.join(ASSETS, "sample_clip.mp4")),
                pg.wait_for_timeout(1600),
            )
        )

        # 3. PDF Compress live recording + 4K plate
        def run_pdf(page):
            page.goto("https://muxaro.vercel.app/tools/pdf/compress", wait_until="networkidle")
            page.evaluate(CURSOR_JS)
            page.wait_for_timeout(600)
            pos = (650, 420)
            samp = page.locator("button:has-text('Try sample PDF')").first
            pos = move_and_click(page, samp, pos, wait_after=1200)
            comp = page.locator("button:has-text('Compress PDF')").last
            pos = move_and_click(page, comp, pos, wait_after=3000)
            page.wait_for_timeout(1200)

        record_clip(browser, storage, "pdf_compress", run_pdf)
        save_4k_plate(browser, storage, "https://muxaro.vercel.app/tools/pdf", "plate_pdf_hub.png")

        # 4. Audio DAW live recording + 4K plate
        def run_audio(page):
            page.goto("https://muxaro.vercel.app/tools/audio-editor", wait_until="networkidle")
            page.evaluate(CURSOR_JS)
            page.wait_for_timeout(500)
            page.locator("input[type='file']").first.set_input_files(os.path.join(ASSETS, "sample_audio.wav"))
            page.wait_for_timeout(2400)
            page.evaluate("window.scrollTo({top: 220, behavior: 'smooth'})")
            page.wait_for_timeout(1400)

        record_clip(browser, storage, "audio_daw", run_audio)
        save_4k_plate(
            browser, storage, "https://muxaro.vercel.app/tools/audio-editor", "plate_audio_daw.png",
            lambda pg: (
                pg.locator("input[type='file']").first.set_input_files(os.path.join(ASSETS, "sample_audio.wav")),
                pg.wait_for_timeout(2000),
            )
        )

        # 5. Image Studio + JSON Studio live recordings & 4K plates
        def run_image(page):
            page.goto("https://muxaro.vercel.app/tools/image", wait_until="networkidle")
            page.evaluate(CURSOR_JS)
            page.wait_for_timeout(500)
            page.locator("input[type='file']").first.set_input_files(os.path.join(ASSETS, "sample_photo.png"))
            page.wait_for_timeout(1500)
            pos = (500, 450)
            run_btn = page.locator("button:has-text('Run Local Processor')").first
            pos = move_and_click(page, run_btn, pos, wait_after=2200)

        record_clip(browser, storage, "image_studio", run_image)
        save_4k_plate(
            browser, storage, "https://muxaro.vercel.app/tools/data/json-studio", "plate_json_studio.png",
            lambda pg: (
                pg.locator("button:has-text('Sample')").first.click(),
                pg.wait_for_timeout(1200),
            )
        )

        # 6. Copilot (/ai) live recording + 4K plate
        def run_copilot(page):
            page.goto("https://muxaro.vercel.app/ai", wait_until="networkidle")
            page.evaluate(CURSOR_JS)
            page.wait_for_timeout(700)
            pos = (700, 480)
            samp = page.locator("button:has-text('Sample Report PDF')").first
            pos = move_and_click(page, samp, pos, wait_after=1000)
            ta = page.locator("textarea").first
            pos = move_and_click(page, ta, pos, wait_after=250)
            ta.type("/pdf-excel", delay=60)
            page.wait_for_timeout(300)
            send = page.locator("button:has-text('Send')").first
            pos = move_and_click(page, send, pos, wait_after=1400)
            page.wait_for_selector("button:has-text('Run Steps')", timeout=10000)
            run_steps = page.locator("button:has-text('Run Steps')").first
            pos = move_and_click(page, run_steps, pos, wait_after=3500)
            page.wait_for_timeout(1500)

        record_clip(browser, storage, "copilot", run_copilot)
        save_4k_plate(browser, storage, "https://muxaro.vercel.app/docs/security", "plate_docs_security.png")

        browser.close()
        print("ALL REAL MUXARO CAPTURES COMPLETE!")

if __name__ == "__main__":
    main()
