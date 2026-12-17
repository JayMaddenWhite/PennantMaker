"""Build the looping social card GIF (and its first frame as a PNG).

Usage: python3 build/brand/make-social-gif.py
Reads social-card-base.png (the card with no pennant; re-render it from social-card.html
with the .flag element hidden) and every image in social-pennants/, in file-name order.
Add a pennant by dropping a transparent PNG/WebP export into social-pennants/.
"""
import os, glob
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
HOLD_MS, FADE_STEPS, FADE_MS = 2200, 4, 70
WIDTH, RIGHT, CENTER_Y, TILT = 600, 1250, 282, 5

base = Image.open(os.path.join(HERE, 'social-card-base.png')).convert('RGBA')
files = sorted(f for f in glob.glob(os.path.join(HERE, 'social-pennants', '*')) if f.lower().endswith(('.png', '.webp')))

def layer(path):
    im = Image.open(path).convert('RGBA'); im = im.crop(im.getbbox())
    im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS).rotate(TILT, resample=Image.BICUBIC, expand=True)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.putalpha(im.split()[3].point(lambda v: int(v * .45)))
    sh = sh.filter(ImageFilter.GaussianBlur(14))
    L = Image.new('RGBA', base.size, (0, 0, 0, 0)); x, y = RIGHT - im.width, CENTER_Y - im.height // 2
    L.alpha_composite(sh, (x + 6, y + 18)); L.alpha_composite(im, (x, y)); return L

Ls = [layer(f) for f in files]
frames, dur, holds = [], [], []
for i, L in enumerate(Ls):
    f = base.copy(); f.alpha_composite(L); frames.append(f); holds.append(f); dur.append(HOLD_MS)
    for k in range(1, FADE_STEPS + 1):
        f = base.copy(); f.alpha_composite(Image.blend(L, Ls[(i + 1) % len(Ls)], k / (FADE_STEPS + 1))); frames.append(f); dur.append(FADE_MS)

# one palette shared by every frame, sampled from the base and each pennant
rows = (len(holds) + 2) // 3
m = Image.new('RGB', (1280, 640 + rows * 213)); m.paste(base.convert('RGB'), (0, 0))
for j, h in enumerate(holds): m.paste(h.convert('RGB').crop((600, 90, 1280, 470)).resize((426, 213)), ((j % 3) * 426, 640 + (j // 3) * 213))
pal = m.quantize(colors=232, method=Image.MEDIANCUT)
q = [fr.convert('RGB').quantize(palette=pal, dither=Image.FLOYDSTEINBERG) for fr in frames]
out = os.path.join(HERE, 'social-card.gif')
q[0].save(out, save_all=True, append_images=q[1:], duration=dur, loop=0, optimize=True)
frames[0].convert('RGB').save(os.path.join(HERE, 'social-card.png'))
print(f'{len(files)} pennants, {len(frames)} frames, {os.path.getsize(out) // 1024} KB -> {out}')
