# Packs the crowd's photographs into public/crowd. No Blender needed, only Pillow.
# When the people, poses or clothes of the crowd change (src/crowd.js): open the game on the dev server, call crowdNegatives(gl, (person, pass, rgba, w, h) => ...)
# from the console and save, for each person, one PNG of 1092 x 7680: the masks' colours, then the normals' colours, then both alphas in red and green.
#   python3 blender/crowd.py <folder with 0.png to 11.png>
import sys
from PIL import Image
W, H = 1092, 2560
for v in range(12):
    im = Image.open(f'{sys.argv[1]}/{v}.png').convert('RGB'); mask, norm, alpha = [im.crop((0, H * i, W, H * (i + 1))) for i in range(3)]
    out = Image.new('L', (W * 4, H * 2))
    for r, (k, a) in enumerate(((mask, alpha.getchannel('R')), (norm, alpha.getchannel('G')))):
        for c, p in enumerate((*k.split(), a)): out.paste(p, (W * c, H * r))
    out.convert('RGB').save(f'public/crowd/{v}.webp', quality=72, method=6)
