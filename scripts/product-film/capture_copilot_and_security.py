import os
from playwright.sync_api import sync_playwright

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
CAPTURES = os.path.join(SCRATCH, "captures")

CURSOR_JS = """
(() => {
  if (document.getElementById('__mx_cursor')) return;
  const el = document.createElement('div');
  el.id = '__mx_cursor';
  el.style.cssText = 'position:fixed;left:-60px;top:-60px;width:24px;height:24px;pointer-events:none;z-index:2147483647;transform:translate(-2px,-2px);transition:transform 90ms cubic-bezier(0.22,1,0.36,1);';
  el.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4.5 2.5L19.5 11.5L12.2 13.6L9.1 20.5L4.5 2.5Z" fill="#1A1612" stroke="#FFFFFF" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(el);
  window.__moveCursor = (x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
  window.__clickPulse = () => {
    el.style.transform = 'translate(-2px,-2px) scale(0.84)';
    setTimeout(() => { el.style.transform = 'translate(-2px,-2px) scale(1)'; }, 130);
  };
})();
"""

def smooth_move(page, x0, y0, x1, y1, steps=20, delay_ms=15):
    page.evaluate(CURSOR_JS)
    for i in range(1, steps + 1):
        t = i / steps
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
    smooth_move(page, cur_pos[0], cur_pos[1], tx, ty, steps=20, delay_ms=15)
    page.evaluate("window.__clickPulse && window.__clickPulse()")
    page.mouse.click(tx, ty)
    page.wait_for_timeout(wait_after)
    return (tx, ty)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        base_ctx = b.new_context(viewport={"width": 1600, "height": 900})
        pg0 = base_ctx.new_page()
        pg0.goto("https://muxaro.vercel.app/", wait_until="domcontentloaded")
        pg0.wait_for_timeout(1200)
        btn = pg0.locator("button:has-text('Essential only')")
        if btn.count() > 0:
            btn.first.click()
            pg0.wait_for_timeout(300)
        storage = base_ctx.storage_state()
        base_ctx.close()

        # Record Copilot cleanly
        vid_dir = os.path.join(CAPTURES, "raw_copilot_v2")
        os.makedirs(vid_dir, exist_ok=True)
        ctx = b.new_context(
            viewport={"width": 1600, "height": 900},
            record_video_dir=vid_dir,
            record_video_size={"width": 1600, "height": 900},
            storage_state=storage,
        )
        page = ctx.new_page()
        page.goto("https://muxaro.vercel.app/ai", wait_until="networkidle")
        page.evaluate(CURSOR_JS)
        page.wait_for_timeout(700)
        pos = (700, 480)
        samp = page.locator("button:has-text('Sample Report PDF')").first
        pos = move_and_click(page, samp, pos, wait_after=1100)
        ta = page.locator("textarea").first
        pos = move_and_click(page, ta, pos, wait_after=250)
        ta.fill("/pdf-excel")
        page.wait_for_timeout(350)
        send = page.locator("button[aria-label='Send message']").first
        pos = move_and_click(page, send, pos, wait_after=1500)
        page.wait_for_selector("button:has-text('Run Steps')", timeout=12000)
        run_steps = page.locator("button:has-text('Run Steps')").first
        pos = move_and_click(page, run_steps, pos, wait_after=3500)
        page.wait_for_timeout(1500)
        vid = page.video
        ctx.close()
        if vid:
            dst = os.path.join(CAPTURES, "copilot.webm")
            if os.path.exists(dst):
                os.remove(dst)
            os.replace(vid.path(), dst)
            print("Saved copilot.webm")

        # Save 4K plates of Copilot completed + /docs/security
        ctx4k = b.new_context(viewport={"width": 1600, "height": 900}, device_scale_factor=2.4, storage_state=storage)
        p4k = ctx4k.new_page()
        p4k.goto("https://muxaro.vercel.app/ai", wait_until="networkidle")
        p4k.wait_for_timeout(600)
        p4k.locator("button:has-text('Sample Report PDF')").first.click()
        p4k.wait_for_timeout(1000)
        p4k.locator("textarea").first.fill("/pdf-excel")
        p4k.locator("button[aria-label='Send message']").first.click()
        p4k.wait_for_selector("button:has-text('Run Steps')", timeout=12000)
        p4k.locator("button:has-text('Run Steps')").first.click()
        p4k.wait_for_timeout(3500)
        p4k.screenshot(path=os.path.join(CAPTURES, "plate_copilot_done.png"), type="png")
        print("Saved plate_copilot_done.png")

        p4k.goto("https://muxaro.vercel.app/docs/security", wait_until="networkidle")
        p4k.wait_for_timeout(800)
        p4k.screenshot(path=os.path.join(CAPTURES, "plate_docs_security.png"), type="png")
        print("Saved plate_docs_security.png")
        ctx4k.close()
        b.close()

if __name__ == "__main__":
    main()
