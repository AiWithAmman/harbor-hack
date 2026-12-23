"""Renders the stills shown while the 3D scene loads. Run from the repo root after changing the opening view, then build again."""
import subprocess,time,cv2,numpy as np
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8123','-d','docs'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);time.sleep(.6)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    for n,w,h,s,m in (('wide',1920,800,1.25,False),('tall',800,889,1.5,True),('square',1200,1300,1.4,False)):
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=s,has_touch=m,is_mobile=m);pg=c.new_page();pg.set_default_timeout(300000)
        pg.goto(f'http://localhost:8123/?preview&dpr={s}');pg.wait_for_function('!!window.shot');pg.add_style_tag(content='body::after{display:none!important}main,nav,.bar,#still,#loading{visibility:hidden!important}');pg.evaluate('()=>{document.querySelector("#still")?.remove();shot(4,1)}');time.sleep(.5)
        pg.screenshot(path=f'/tmp/{n}.png');i=cv2.imread(f'/tmp/{n}.png');cv2.imwrite(f'src/opening-{n}.webp',i,[cv2.IMWRITE_WEBP_QUALITY,80]);print(n,i.shape);c.close()
    b.close()
finally: srv.kill()
