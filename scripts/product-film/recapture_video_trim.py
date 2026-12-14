import os
from playwright.sync_api import sync_playwright

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
ASSETS = os.path.join(SCRATCH, "assets")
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

def smooth_move(page, x0, y0, x1, y1, steps=18, delay_ms=15):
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
    smooth_move(page, cur_pos[0], cur_pos[1], tx, ty, steps=18, delay_ms=15)
    page.evaluate("window.__clickPulse && window.__clickPulse()")
    page.mouse.click(tx, ty)
    page.wait_for_timeout(wait_after)
    return (tx, ty)

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx0 = b.new_context(viewport={"width": 1600, "height": 900})
        pg0 = ctx0.new_page()
        pg0.goto("https://muxaro.vercel.app/", wait_until="domcontentloaded")
        pg0.wait_for_timeout(1200)
        btn = pg0.locator("button:has-text('Essential only')")
        if btn.count() > 0: btn.first.click()
        storage = ctx0.storage_state()
        ctx0.close()

        vid_dir = os.path.join(CAPTURES, "raw_vid_v4")
        os.makedirs(vid_dir, exist_ok=True)
        ctx = b.new_context(viewport={"width": 1600, "height": 900}, record_video_dir=vid_dir, record_video_size={"width": 1600, "height": 900}, storage_state=storage)
        page = ctx.new_page()
        page.goto("https://muxaro.vercel.app/tools/video-trimmer", wait_until="networkidle")
        page.evaluate(CURSOR_JS)
        page.wait_for_timeout(600)
        page.locator("input[type='file']").first.set_input_files(os.path.join(ASSETS, "sample_clip.mp4"))
        page.wait_for_timeout(1800)
        pos = (520, 460)
        page.evaluate("window.scrollTo({top: 440, behavior: 'smooth'})")
        page.wait_for_timeout(700)
        end_inp = page.locator("input[value='00:00:08'], input[placeholder*='00:00']").last
        if end_inp.count() > 0:
            pos = move_and_click(page, end_inp, pos, wait_after=250)
            end_inp.fill("00:00:04")
            page.wait_for_timeout(300)
        trim_btn = page.locator("button:has-text('Trim & Export Clip')").first
        pos = move_and_click(page, trim_btn, pos, wait_after=500)

        # Wait specifically for the WorkspaceResultCard containing Download button inside <main>
        for sec in range(45):
            card = page.locator("main [role='status']:has(button:has-text('Download'))")
            if card.count() > 0:
                print("Result card appeared at", sec, "s")
                # Center the result card cleanly in the viewport!
                page.evaluate("""() => {
                  const el = document.querySelector("main [role='status']");
                  if (el) {
                    const r = el.getBoundingClientRect();
                    window.scrollBy({ top: r.top - 260, behavior: 'smooth' });
                  }
                }""")
                break
            page.wait_for_timeout(1000)
        page.wait_for_timeout(2400)
        page.screenshot(path=os.path.join(CAPTURES, "plate_video_trim_done.png"), type="png")
        vid = page.video
        ctx.close()
        if vid:
            dst = os.path.join(CAPTURES, "video_trim.webm")
            if os.path.exists(dst): os.remove(dst)
            os.replace(vid.path(), dst)
            print("Saved centered video_trim.webm")
        b.close()

if __name__ == "__main__":
    main()
