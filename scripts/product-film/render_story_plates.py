import os
from playwright.sync_api import sync_playwright

SCRATCH = r"C:\Users\sbhrn\.gemini\antigravity\brain\9cd0eb3f-7535-4e9b-ae8e-50e7970ca4ef\scratch"
CAPTURES = os.path.join(SCRATCH, "captures")
PLATES = os.path.join(SCRATCH, "story_plates")
os.makedirs(PLATES, exist_ok=True)

MUXARO_SVG = """
<svg width="72" height="72" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <path d="M5 26V6.4C5 5.63 5.93 5.24 6.48 5.79L14.55 13.86V20.22L9.2 14.87V26H5Z" fill="currentColor"/>
  <path d="M27 26V6.4C27 5.63 26.07 5.24 25.52 5.79L16 15.31V21.67L22.8 14.87V26H27Z" fill="currentColor" fill-opacity="0.72"/>
</svg>
"""

COMMON_CSS = """
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1600px; height: 900px; overflow: hidden;
    font-family: 'Geist', 'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif;
    -webkit-font-smoothing: antialiased;
    background: #F6F1E7;
    color: #1A1612;
  }
  .grid-bg {
    position: absolute; inset: 0;
    background-image:
      linear-gradient(to right, rgba(38, 30, 20, 0.045) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(38, 30, 20, 0.045) 1px, transparent 1px);
    background-size: 80px 80px;
  }
  .mono {
    font-family: 'Geist Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  }
"""

HTML_SCENE_01 = f"""<!doctype html><html><head><meta charset="utf-8"><style>
{COMMON_CSS}
.stage {{ position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; flex-direction: column; }}
.tabs-row {{
  display: flex; gap: 12px; align-items: center; justify-content: center; flex-wrap: wrap; max-width: 820px;
  opacity: 0; transform: translateY(10px);
  animation: fadeScatter 5.2s cubic-bezier(0.22, 1, 0.36, 1) 0.2s forwards;
}}
.tab-chip {{
  padding: 9px 18px; border-radius: 999px; border: 1px solid rgba(38,30,20,0.12);
  background: #FCF9F2; color: #4D453B; font-size: 15px; font-weight: 500;
  letter-spacing: -0.01em;
}}
.center-brand {{
  position: absolute; display: flex; flex-direction: column; align-items: center; gap: 20px;
  opacity: 0; transform: translateY(14px) scale(0.98);
  animation: brandReveal 1.6s cubic-bezier(0.22, 1, 0.36, 1) 3.9s forwards;
}}
.wordmark-row {{ display: flex; align-items: center; gap: 18px; }}
.wordmark {{ font-size: 46px; font-weight: 600; letter-spacing: -0.04em; color: #1A1612; }}
.hairline {{ width: 56px; height: 1px; background: rgba(38,30,20,0.22); }}
.sub {{ font-size: 18px; color: #4D453B; letter-spacing: -0.015em; }}
@keyframes fadeScatter {{
  0% {{ opacity: 0; transform: translateY(10px); }}
  18% {{ opacity: 0.92; transform: translateY(0px); }}
  62% {{ opacity: 0.92; transform: translateY(0px); filter: blur(0px); }}
  82% {{ opacity: 0; transform: translateY(-8px) scale(0.97); filter: blur(3px); }}
  100% {{ opacity: 0; }}
}}
@keyframes brandReveal {{
  0% {{ opacity: 0; transform: translateY(14px) scale(0.98); }}
  100% {{ opacity: 1; transform: translateY(0) scale(1); }}
}}
</style></head><body>
<div class="stage">
  <div class="grid-bg"></div>
  <div class="tabs-row">
    <span class="tab-chip">video-trimmer-online</span>
    <span class="tab-chip">pdf-compress-upload</span>
    <span class="tab-chip">audio-extract-v2</span>
    <span class="tab-chip">png-converter-free</span>
    <span class="tab-chip">json-formatter-tab</span>
    <span class="tab-chip">ai-doc-reader</span>
  </div>
  <div class="center-brand">
    <div class="wordmark-row">
      {MUXARO_SVG}
      <span class="wordmark">MUXARO</span>
    </div>
    <div class="hairline"></div>
    <div class="sub">One calm workspace.</div>
  </div>
</div></body></html>"""

HTML_SCENE_06 = f"""<!doctype html><html><head><meta charset="utf-8"><style>
{COMMON_CSS}
body {{ background: #07080B; color: #F8FAFC; }}
.grid-bg {{
  background-image:
    linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px);
}}
.stage {{ position: relative; width: 100%; height: 100%; padding: 72px 110px; display: flex; flex-direction: column; justify-content: center; gap: 40px; }}
.head {{ display: flex; flex-direction: column; gap: 10px; opacity: 0; animation: rise 0.8s cubic-bezier(0.22,1,0.36,1) 0.2s forwards; }}
.kicker {{ font-size: 14px; color: #60A5FA; font-weight: 500; }}
.title {{ font-size: 46px; font-weight: 600; letter-spacing: -0.03em; color: #F8FAFC; }}
.arch-grid {{ display: grid; grid-template-columns: 1.35fr 1fr 0.9fr; gap: 22px; }}
.node {{
  border: 1px solid rgba(255,255,255,0.12); background: #111319; border-radius: 20px; padding: 28px;
  display: flex; flex-direction: column; gap: 16px;
  opacity: 0; transform: translateY(16px);
}}
.node.primary {{ border-color: rgba(62, 132, 244, 0.55); background: linear-gradient(180deg, rgba(37,99,235,0.09) 0%, #111319 100%); animation: rise 0.8s cubic-bezier(0.22,1,0.36,1) 0.55s forwards; }}
.node.secondary {{ animation: rise 0.8s cubic-bezier(0.22,1,0.36,1) 1.05s forwards; }}
.node.tertiary {{ animation: rise 0.8s cubic-bezier(0.22,1,0.36,1) 1.50s forwards; }}
.badge {{
  display: inline-flex; width: fit-content; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 500;
  border: 1px solid rgba(255,255,255,0.12); color: #A1A9B8;
}}
.primary .badge {{ border-color: rgba(96,165,250,0.4); color: #60A5FA; background: rgba(37,99,235,0.12); }}
.node h2 {{ font-size: 22px; font-weight: 600; letter-spacing: -0.02em; }}
.node p {{ font-size: 15px; line-height: 1.55; color: #A1A9B8; }}
.list {{ display: flex; flex-direction: column; gap: 10px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08); }}
.row {{ display: flex; justify-content: space-between; font-size: 13px; color: #CBD5E1; }}
.row span:last-child {{ color: #737C8C; }}
@keyframes rise {{ to {{ opacity: 1; transform: translateY(0); }} }}
</style></head><body>
<div class="stage">
  <div class="grid-bg"></div>
  <div class="head">
    <div class="kicker mono">Privacy &amp; Execution Architecture</div>
    <div class="title">Local-first by default. Transparent when hybrid.</div>
  </div>
  <div class="arch-grid">
    <div class="node primary">
      <div class="badge mono">Browser Tab · WebAssembly + WebGPU</div>
      <h2>On-Device Execution</h2>
      <p>PDF Studio, Image Lab, Audio DAW, Dev &amp; Data utilities, Pyodide Python, and Tier-1 Video run directly in browser memory.</p>
      <div class="list mono">
        <div class="row"><span>PDF &amp; Image Engines</span><span>0 bytes uploaded</span></div>
        <div class="row"><span>Audio DAW &amp; FFmpeg.wasm</span><span>Local memory</span></div>
        <div class="row"><span>Local WebGPU Models</span><span>On-device</span></div>
      </div>
    </div>
    <div class="node secondary">
      <div class="badge mono">Explicit Opt-In Only</div>
      <h2>Hybrid &amp; User-Controlled APIs</h2>
      <p>Remote stream fetching, ephemeral cloud workers for heavy media, or BYO API keys run strictly when invoked.</p>
      <div class="list mono">
        <div class="row"><span>Ollama / LM Studio</span><span>Local endpoint</span></div>
        <div class="row"><span>Gemini / OpenAI / Claude</span><span>User-supplied key</span></div>
        <div class="row"><span>Ephemeral Worker Purge</span><span>60-minute TTL</span></div>
      </div>
    </div>
    <div class="node tertiary">
      <div class="badge mono">Optional Companion</div>
      <h2>Native Desktop &amp; Mobile</h2>
      <p>Step outside the browser 2 GB WASM heap for files over 500 MB with native Windows x64 and Android builds.</p>
      <div class="list mono">
        <div class="row"><span>Windows x64</span><span>Zero-copy path</span></div>
        <div class="row"><span>Android APK</span><span>Native runtime</span></div>
        <div class="row"><span>Checksums</span><span>SHA-256 verified</span></div>
      </div>
    </div>
  </div>
</div></body></html>"""

HTML_SCENE_07 = f"""<!doctype html><html><head><meta charset="utf-8"><style>
{COMMON_CSS}
.stage {{ position: relative; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; flex-direction: column; gap: 26px; }}
.mark {{ display: flex; align-items: center; gap: 22px; opacity: 0; transform: translateY(14px); animation: rise 1.0s cubic-bezier(0.22,1,0.36,1) 0.2s forwards; }}
.mark svg {{ width: 64px; height: 64px; color: #1A1612; }}
.brand {{ font-size: 60px; font-weight: 600; letter-spacing: -0.045em; color: #1A1612; }}
.tagline {{ font-size: 28px; font-weight: 500; letter-spacing: -0.025em; color: #4D453B; opacity: 0; animation: rise 0.9s cubic-bezier(0.22,1,0.36,1) 0.75s forwards; }}
.cta {{
  margin-top: 8px; padding: 12px 26px; border-radius: 999px; background: #1E4ED0; color: #FAFCFF;
  font-size: 16px; font-weight: 500; letter-spacing: -0.01em;
  opacity: 0; animation: rise 0.9s cubic-bezier(0.22,1,0.36,1) 1.25s forwards;
}}
.url {{ font-size: 15px; color: #6C6255; opacity: 0; animation: rise 0.9s cubic-bezier(0.22,1,0.36,1) 1.5s forwards; }}
@keyframes rise {{ to {{ opacity: 1; transform: translateY(0); }} }}
</style></head><body>
<div class="stage">
  <div class="grid-bg"></div>
  <div class="mark">
    {MUXARO_SVG}
    <span class="brand">MUXARO</span>
  </div>
  <div class="tagline">636 Tools. One Workspace.</div>
  <div class="cta">Explore Muxaro</div>
  <div class="url mono">https://muxaro.vercel.app/</div>
</div></body></html>"""

def record_story_clip(browser, name, html_content, wait_ms=5500):
    html_path = os.path.join(PLATES, f"{name}.html")
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html_content)

    # Record live motion video at 1600x900
    vid_dir = os.path.join(PLATES, f"raw_{name}")
    os.makedirs(vid_dir, exist_ok=True)
    ctx = browser.new_context(
        viewport={"width": 1600, "height": 900},
        record_video_dir=vid_dir,
        record_video_size={"width": 1600, "height": 900},
    )
    page = ctx.new_page()
    page.goto(f"file:///{html_path.replace(os.sep, '/')}")
    page.wait_for_timeout(wait_ms)
    vid = page.video
    ctx.close()
    if vid:
        dst = os.path.join(PLATES, f"{name}.webm")
        if os.path.exists(dst):
            os.remove(dst)
        os.replace(vid.path(), dst)

    # Also save settled 4K still plate (3840x2160)
    ctx4k = browser.new_context(viewport={"width": 1600, "height": 900}, device_scale_factor=2.4)
    p4k = ctx4k.new_page()
    p4k.goto(f"file:///{html_path.replace(os.sep, '/')}")
    p4k.wait_for_timeout(wait_ms)
    p4k.screenshot(path=os.path.join(PLATES, f"{name}_4k.png"), type="png")
    ctx4k.close()
    print(f"Rendered {name}.webm & {name}_4k.png")

def main():
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True)
        record_story_clip(b, "story_01", HTML_SCENE_01, wait_ms=6200)
        record_story_clip(b, "story_06", HTML_SCENE_06, wait_ms=4200)
        record_story_clip(b, "story_07", HTML_SCENE_07, wait_ms=3600)
        b.close()

if __name__ == "__main__":
    main()
