import os
from PIL import Image
from playwright.sync_api import sync_playwright

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
CAPTURES = os.path.join(SCRATCH, "captures")
PLATES = os.path.join(SCRATCH, "story_plates")

hero_b64_path = os.path.join(CAPTURES, "plate_home_hero.png").replace(os.sep, "/")

POSTER_HTML = f"""<!doctype html><html><head><meta charset="utf-8"><style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1920px; height: 1080px; overflow: hidden;
    background: #07080B; color: #F8FAFC;
    font-family: 'Geist', 'Inter', 'Segoe UI', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }}
  .stage {{
    position: relative; width: 100%; height: 100%;
    display: flex; flex-direction: column; align-items: center; justify-content: flex-end;
    padding: 58px 110px 0;
    background:
      radial-gradient(1100px 420px at 50% 0%, rgba(30, 78, 208, 0.24), transparent 70%),
      linear-gradient(180deg, #090B10 0%, #07080B 100%);
  }}
  .grid {{
    position: absolute; inset: 0; pointer-events: none;
    background-image:
      linear-gradient(to right, rgba(255, 255, 255, 0.03) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
    background-size: 80px 80px;
    mask-image: radial-gradient(ellipse 80% 70% at 50% 30%, black 30%, transparent 100%);
  }}
  .header {{
    position: relative; z-index: 2; text-align: center;
    display: flex; flex-direction: column; align-items: center; gap: 14px;
    margin-bottom: 42px;
  }}
  .brand-row {{
    display: inline-flex; align-items: center; gap: 12px;
    padding: 7px 16px; border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.12);
    background: rgba(17, 19, 25, 0.82);
    font-size: 14px; font-weight: 500; letter-spacing: -0.01em; color: #CBD5E1;
  }}
  .title {{
    font-size: 56px; font-weight: 600; letter-spacing: -0.035em; line-height: 1.06;
    color: #F8FAFC;
  }}
  .sub {{
    font-size: 20px; color: #A1A9B8; letter-spacing: -0.015em;
  }}
  .frame {{
    position: relative; z-index: 2; width: 1440px; height: 690px;
    border-radius: 22px 22px 0 0; overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.14); border-bottom: none;
    box-shadow: 0 -10px 60px rgba(30, 78, 208, 0.16), 0 24px 70px rgba(0, 0, 0, 0.75);
  }}
  .frame img {{
    width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block;
  }}
  .vignette {{
    position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(180deg, transparent 62%, rgba(7, 8, 11, 0.85) 100%);
  }}
</style></head><body>
<div class="stage">
  <div class="grid"></div>
  <div class="header">
    <div class="brand-row">
      <svg width="16" height="16" viewBox="0 0 32 32" fill="none">
        <path d="M5 26V6.4C5 5.63 5.93 5.24 6.48 5.79L14.55 13.86V20.22L9.2 14.87V26H5Z" fill="#60A5FA"/>
        <path d="M27 26V6.4C27 5.63 26.07 5.24 25.52 5.79L16 15.31V21.67L22.8 14.87V26H27Z" fill="#60A5FA" fill-opacity="0.72"/>
      </svg>
      <span>MUXARO · Product Film</span>
    </div>
    <h1 class="title">636 Tools. One Workspace.</h1>
    <p class="sub">Local-first PDF, video, audio, image, developer &amp; Copilot studios.</p>
  </div>
  <div class="frame">
    <img src="file:///{hero_b64_path}" alt="MUXARO live workspace" />
    <div class="vignette"></div>
  </div>
</div></body></html>"""

def main():
    html_p = os.path.join(PLATES, "poster.html")
    with open(html_p, "w", encoding="utf-8") as f:
        f.write(POSTER_HTML)
    png_p = os.path.join(PLATES, "muxaro-film-poster.png")
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        ctx = b.new_context(viewport={"width": 1920, "height": 1080})
        pg = ctx.new_page()
        pg.goto(f"file:///{html_p.replace(os.sep, '/')}")
        pg.wait_for_timeout(500)
        pg.screenshot(path=png_p, type="png")
        b.close()
    im = Image.open(png_p).convert("RGB")
    im.save(os.path.join(PLATES, "muxaro-film-poster.webp"), "WEBP", quality=86, method=6)
    im.save(os.path.join(PLATES, "muxaro-film-poster.jpg"), "JPEG", quality=88, optimize=True)
    print("Poster generated:", os.path.getsize(os.path.join(PLATES, "muxaro-film-poster.webp")), "bytes webp")

if __name__ == "__main__":
    main()
