"""第1大陸「翠風の大陸」の地形図（ファンタジー版）。
座標：0〜1000（1単位＝約2m、陸地は約2km四方）。x＝東向き、y＝南向き（画像の下が南）。
出力：heightmap.npy（高さ[m]）、map-01-suifu-terrain.png
"""
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patheffects as pe
from matplotlib import font_manager
from matplotlib.patches import Polygon, Rectangle, Circle, Ellipse, Arc
from scipy.ndimage import gaussian_filter, zoom

FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
font_manager.fontManager.addfont(FONT)
plt.rcParams["font.family"] = font_manager.FontProperties(fname=FONT).get_name()

N = 1000
rng = np.random.default_rng(11)
y, x = np.mgrid[0:N, 0:N].astype(float)


def gauss(cx, cy, amp, s):
    return amp * np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s))


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fbm(octaves=5, base=6, seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((N, N)); amp = 1.0
    for o in range(octaves):
        size = base * 2 ** o
        g = r.standard_normal((size + 1, size + 1))
        out += amp * zoom(g, N / size, order=3)[:N, :N]
        amp *= 0.5
    return out / np.abs(out).max()


n1, n2, n3, n4 = fbm(seed=1), fbm(seed=2), fbm(seed=3, base=4), fbm(seed=4, base=10)
# 境界をゆがめるための座標（区間の境目を自然な曲線にする）
wx, wy = x + 45 * n1, y + 45 * n2

# ---- 陸地の形（大陸） ----
rx = np.where(x < 500, 470, 482); ry = np.where(y < 495, 482, 455)
q = ((np.abs(x - 500) / rx) ** 6 + (np.abs(y - 495) / ry) ** 6) ** (1 / 6)
q += 0.045 * n3 + 0.02 * n4
q += gauss(40, 600, 0.10, 45) / 1.0      # 西の入り江
q += gauss(960, 420, 0.08, 40)           # 東の入り江
land = q < 1

# ---- 高さ ----
h = np.full((N, N), 38.0)
h += 110 * smooth(470, 60, y)
h -= 60 * smooth(330, 0, x) * smooth(500, 150, y)
h += gauss(880, 150, 230, 160)
h += gauss(960, 300, 110, 110)
h += gauss(780, 560, 55, 130)
h += gauss(885, 505, 95, 60)
h += gauss(690, 640, 30, 90)
h += gauss(115, 115, 95, 170) - gauss(115, 115, 55, 65)
h += gauss(440, 120, 35, 55)
h -= gauss(170, 400, 75, 190)
h += gauss(500, 880, 18, 70)
h += gauss(335, 600, 14, 35)             # 環状列石の小丘
h += 16 * n4
h = gaussian_filter(h, 2)
east = smooth(720, 820, x)
coastfall = smooth(1.0, 0.86, q) * (1 - east) + smooth(1.0, 0.965, q) * east   # 東側は崖
h = h * coastfall - 10 * (q >= 1)

rivers = {
    "渓谷川": [(880, 95), (865, 160), (830, 225), (770, 285), (690, 325), (600, 335), (520, 340),
              (450, 358), (380, 335), (318, 345), (300, 380)],
    "古樹の小川": [(435, 150), (400, 205), (345, 250), (295, 270), (262, 262)],
    "湖尻川": [(185, 565), (200, 640), (195, 720), (220, 800), (250, 880), (262, 955)],
}


def dist_to_poly(pts):
    d = np.full((N, N), 1e9)
    for (x1, y1), (x2, y2) in zip(pts[:-1], pts[1:]):
        vx, vy = x2 - x1, y2 - y1
        t = np.clip(((x - x1) * vx + (y - y1) * vy) / (vx * vx + vy * vy), 0, 1)
        d = np.minimum(d, np.hypot(x - (x1 + t * vx), y - (y1 + t * vy)))
    return d


gorge = rivers["渓谷川"][:5]
dg = dist_to_poly(gorge)
h -= 85 * np.exp(-(dg / 22) ** 2)
for pts in rivers.values():
    h -= 10 * np.exp(-(dist_to_poly(pts) / 12) ** 2)
ang = np.arctan2(y - 400, x - 170)
lake = ((x - 170) / 150) ** 2 + ((y - 400) / 170) ** 2 < 1 + 0.10 * np.sin(3 * ang + 0.7) + 0.06 * np.sin(7 * ang + 2.1) + 0.04 * np.sin(11 * ang)
lake_level = 24.0
h = np.where(lake, np.minimum(h, lake_level - 6), h)
blend = smooth(960, 840, y)
h = np.where(~lake & land, h + blend * np.clip(lake_level + 3 - h, 0, None), h)
# ---- 守護神の聖域（D3）：窪地・結界の切り通し・谷間の壁 ----
SANCT = (115, 115)
SANCT_H = 84.0
d_s = np.hypot(x - SANCT[0], y - SANCT[1])
# 谷間の壁：結界の切り通し（250,112）を残し、北の崖から南の湖まで切り立った壁で閉じる
BARRIER_CELL = (250, 112)
wall_x = BARRIER_CELL[0] + 12 * np.sin((y - BARRIER_CELL[1]) / 38)
wall_gap = smooth(8, 16, np.abs(y - BARRIER_CELL[1]))
wall_span = smooth(30, 60, y) * smooth(262, 244, y)
h_orig = h.copy()
h += 140 * np.exp(-((x - wall_x) / 4.5) ** 2) * wall_gap * wall_span
# 窪地から切り通しへの坂道
ramp_t = np.clip((x - 150) / (BARRIER_CELL[0] - 150), 0, 1)
ramp_h = SANCT_H + (h_orig[BARRIER_CELL[1], BARRIER_CELL[0]] - SANCT_H) * ramp_t
ramp_w = np.exp(-(((y - (112 + 3 * np.sin((x - 150) / 30))) / 16) ** 2)) * smooth(300, 260, x) * smooth(100, 140, x)
basin_w = smooth(60, 34, d_s)
mw = np.maximum(basin_w, np.where(np.abs(y - 112) < 60, ramp_w, 0))
mw = np.where(mw < 1e-3, 0, mw)   # 裾の細かい値は無視する（ほかの地形を変えない）
target = np.where(x < 150, SANCT_H, ramp_h)
h_new = h * (1 - mw) + target * mw
region = smooth(330, 280, x) * smooth(40, 80, x)
h = np.where(region > 0, gaussian_filter(h_new, 1.5) * (mw > 0) + h_new * (mw == 0), h)

# ---- 王都の城の丘（第8段階 H5）：城のまわりを盛り上げ、港へ下りる坂道を刻む ----
# 座標は m（王都の中心＝出現位置 (0, -757) からの差。x＝東、z＝北）。値は shared/src/capitalLayout.ts と合わせる
CAP_X, CAP_Z = 0.0, -757.0
ux = (2 * x - 999) - CAP_X
uz = (999 - 2 * y) - CAP_Z
HILL_TOP = 83.0                       # 城の土台の高さ（広場より約30m高い）
PLATEAU_HALF_X, PLATEAU_N, PLATEAU_S = 30.0, -66.0, -98.0   # 頂上の平らな所
ex = np.maximum(np.abs(ux) - PLATEAU_HALF_X, 0)               # 東西：なだらかな尾根
en = np.maximum(uz - PLATEAU_N, 0)                            # 北：広場へ下る坂
es = np.maximum(PLATEAU_S - uz, 0)                            # 南：海への崖
hill = HILL_TOP - np.sqrt((0.25 * ex) ** 2 + (0.5 * en) ** 2) - 3.0 * es
hill_w = (hill > h) & land & (np.abs(ux) < 420) & (uz > -200) & (uz < 80)
h_hill = np.where(hill_w, hill, h)
grow = gaussian_filter(hill_w.astype(float), 2) > 0
h = np.where(grow, gaussian_filter(h_hill, 1.0), h)
# 港への坂道：城の東から城壁の南東の小さな門を通り、浜の港まで一定の傾きで下る
HARBOR_ROAD = [(30, -66), (80, -64), (121, -62), (165, -76), (189, -95), (196, -112), (186, -126), (165, -132), (140, -133)]
ROAD_TOP, ROAD_END = HILL_TOP, 3.0
road_d = np.full((N, N), 1e9); road_s = np.zeros((N, N)); acc = 0.0
seg_len = [np.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(HARBOR_ROAD[:-1], HARBOR_ROAD[1:])]
for (x1, z1), (x2, z2), L in zip(HARBOR_ROAD[:-1], HARBOR_ROAD[1:], seg_len):
    t = np.clip(((ux - x1) * (x2 - x1) + (uz - z1) * (z2 - z1)) / (L * L), 0, 1)
    d = np.hypot(ux - (x1 + t * (x2 - x1)), uz - (z1 + t * (z2 - z1)))
    closer = d < road_d
    road_d = np.where(closer, d, road_d); road_s = np.where(closer, acc + t * L, road_s); acc += L
road_h = ROAD_TOP + (ROAD_END - ROAD_TOP) * road_s / acc
road_w = smooth(14, 5, road_d)
h_road = h * (1 - road_w) + road_h * road_w
h = np.where(road_w > 0, gaussian_filter(h_road, 1.2), h)   # 曲がり角の縁の段差をならす

sea = ~land
np.save("heightmap.npy", h)
h.astype("<f4").tofile("heightmap-01.f32")   # assets/ へ置く（そのあと tools/pack-heightmap.ts で .hmp を作る）

# ---- 区間（バイオーム）の重み：境目は曲線で、幅を持たせてなめらかに切り替える ----
lake_soft = gaussian_filter(lake.astype(float), 10)
forest_w = smooth(480, 360, wy) * smooth(200, 260, wx + 60 * smooth(300, 100, wy)) \
    * (1 - smooth(215, 255, h)) * (1 - lake_soft) * land
forest_w = np.maximum(forest_w, smooth(260, 120, np.hypot(wx - 115, wy - 115)) * 0.9 * land)   # 聖域を囲む森
clear = smooth(80, 45, np.hypot(x - 115, y - 115)) + smooth(50, 30, np.hypot(x - 500, y - 300))   # 聖域・森の村の空き地
forest_w = np.clip(forest_w - clear, 0, 1)
fields_w = smooth(200, 110, np.hypot((wx - 760) * 0.9, wy - 740)) * land
hills_w = smooth(260, 150, np.hypot(wx - 790, wy - 600)) * land
rock_w = np.clip(smooth(190, 260, h) + 0.9 * gaussian_filter((dg < 48).astype(float), 8) * smooth(60, 140, h + 60), 0, 1) * land
beach_w = smooth(0.955, 0.985, q) * (1 - east) * land
city_w = gaussian_filter((((x - 500) / 85) ** 2 + ((y - 880) / 62) ** 2 < 1).astype(float), 6)
moss_w = gaussian_filter((np.hypot(x - 115, y - 115) < 75).astype(float), 12)
wet_w = smooth(40, 5, np.hypot(x - 185, y - 590) - 25) * land * ~lake   # 湖の南の湿地

C = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)])
def lerp(c1, c2, t):
    return c1 + (c2 - c1) * np.asarray(t)[..., None]

hn = np.clip(h, 0, None)
col = lerp(C("#c4df8e"), C("#8fbd62"), smooth(20, 100, hn))           # 草原
col = lerp(col, C("#a7b06d"), smooth(120, 190, hn))
col = col * (1 + 0.05 * n1[..., None])                                 # 色むら
col = lerp(col, C("#dcc97a"), 0.55 * fields_w)                          # 畑の地帯
col = lerp(col, C("#9fbf6a"), 0.35 * hills_w)
col = lerp(col, C("#3c6a37"), 0.82 * forest_w)                          # 森
col = lerp(col, C("#9b968d"), 0.85 * rock_w)                            # 岩肌
col = lerp(col, C("#8fe3c0"), 0.75 * moss_w)                            # 聖域の光る苔
col = lerp(col, C("#6f9a5a"), 0.7 * wet_w)                              # 湿地
col = lerp(col, C("#ead9a6"), 0.9 * beach_w)                            # 砂浜
col = lerp(col, C("#ece6d6"), 0.9 * city_w)                             # 王都

gy, gx = np.gradient(h)
lx, ly, lz = -0.6, -0.6, 0.55
shade = (-gx * lx - gy * ly + lz * 2.2) / np.sqrt(gx ** 2 + gy ** 2 + 2.2 ** 2) / np.sqrt(lx * lx + ly * ly + lz * lz)
shade = np.clip(0.55 + 0.6 * shade, 0.35, 1.15)
col = np.clip(col * shade[..., None], 0, 1)
# 水（深さで色を変える）
lake_depth = gaussian_filter(lake.astype(float), 7)
col = np.where(lake[..., None], lerp(C("#7cc3e3"), C("#2f78b0"), lake_depth), col)
sea_depth = smooth(1.0, 1.12, q)
col = np.where(sea[..., None], lerp(C("#7cc6dd"), C("#1f5e93"), sea_depth), col)
# 霧（渓谷）
mist = gaussian_filter((dg < 70).astype(float), 18) * (0.6 + 0.4 * n2) * smooth(500, 300, y)
col = lerp(col, C("#f2f5f7"), np.clip(0.55 * mist, 0, 0.55))

fig = plt.figure(figsize=(12, 14.2), dpi=100)
ax = fig.add_axes([0, 0.155, 1, 0.845])
ax.imshow(col, extent=(0, N, N, 0), interpolation="bilinear")
ax.set_xlim(0, N); ax.set_ylim(N, 0); ax.axis("off")
hl = np.where(land & ~lake, h, np.nan)
ax.contour(x, y, hl, levels=np.arange(20, 420, 20), colors="#3b2f20", linewidths=0.4, alpha=0.38)
ax.contour(x, y, hl, levels=np.arange(100, 420, 100), colors="#3b2f20", linewidths=0.9, alpha=0.5)
ax.contour(x, y, q, levels=[1.0], colors="#f8f3e0", linewidths=1.6, alpha=0.9)          # 波打ち際
ax.contour(x, y, q, levels=[1.03], colors="#cfeaf3", linewidths=0.8, alpha=0.6)


def txt(px, py, t, size=12, color="#1f1f1f", weight="bold", style="normal"):
    ax.text(px, py, t, fontsize=size, color=color, ha="center", va="center", fontweight=weight, style=style, zorder=14,
            path_effects=[pe.withStroke(linewidth=3.2, foreground="white" if color != "white" else "#1f1f1f")])

# 川
for name, pts in rivers.items():
    xs, ys = zip(*pts); n = len(pts)
    for i in range(n - 1):
        w = 2.2 + 3.5 * i / (n - 1) if name != "古樹の小川" else 2
        ax.plot(xs[i:i + 2], ys[i:i + 2], color="#5aa6d6", lw=w, solid_capstyle="round", zorder=3)

# 木：密度は森の重みに合わせる（森の縁は木がまばらになり、低木が混ざる）
pts = rng.uniform(0, N, (14000, 2))
for px, py in pts:
    i, j = int(py), int(px)
    w = forest_w[i, j]
    if lake[i, j] or sea[i, j]:
        continue
    if rng.random() < w ** 1.3 * 0.75:
        ax.add_patch(Circle((px, py), rng.uniform(3.5, 7), fc=rng.choice(["#2f5a2a", "#335f2c", "#284f25"]), ec="#1a3518", lw=0.4, alpha=0.9, zorder=2))
    elif 0.12 < w < 0.55 and rng.random() < 0.10:      # 林縁の低木
        ax.add_patch(Circle((px, py), 2.6, fc="#6d9b4a", ec="#3e6428", lw=0.3, zorder=2))
    elif w < 0.12 and city_w[i, j] < 0.2 and fields_w[i, j] < 0.4 and rock_w[i, j] < 0.4 and rng.random() < 0.006:
        ax.add_patch(Circle((px, py), 3.6, fc="#4f8a3a", ec="#2c5a22", lw=0.4, zorder=2))     # 草原の木立
# 葦（湖岸と湿地）
shore = (lake_soft > 0.15) & (lake_soft < 0.5) & ~lake
ys_, xs_ = np.nonzero(shore | (wet_w > 0.5))
for k in rng.choice(len(xs_), 260, replace=False):
    px, py = xs_[k], ys_[k]
    ax.plot([px, px + rng.uniform(-1.5, 1.5)], [py, py - 6], color="#5c7a3a", lw=0.8, zorder=3)
# 花畑
for cx_, cy_ in [(400, 700), (600, 610), (430, 610)]:
    for _ in range(45):
        ax.add_patch(Circle((cx_ + rng.normal(0, 24), cy_ + rng.normal(0, 15)), 1.8, fc=rng.choice(["#f7d64a", "#f29bb3", "#ffffff", "#c9a7f5"]), lw=0, zorder=2))
# 畑（中心ほど多く、外側ほどまばら）
for _ in range(60):
    fx, fy = rng.normal(770, 80), rng.normal(735, 55)
    i, j = int(np.clip(fy, 0, N - 1)), int(np.clip(fx, 0, N - 1))
    if fields_w[i, j] > 0.35 and np.hypot(fx - 700, fy - 722) > 32 and rng.random() < fields_w[i, j]:
        ax.add_patch(Rectangle((fx, fy), rng.uniform(25, 50), rng.uniform(16, 28), angle=rng.uniform(-25, 25),
                               fc=rng.choice(["#e3cf74", "#cfe08a", "#d9b866", "#b9d46a"]), ec="#7f7a3a", lw=0.6, alpha=0.85, zorder=2))
def windmill(px, py):
    ax.add_patch(Rectangle((px - 3, py - 2), 6, 12, fc="#f2ebdc", ec="#5a4a3a", lw=0.8, zorder=7))
    for a in (45, 135):
        t = np.deg2rad(a)
        ax.plot([px - 12 * np.cos(t), px + 12 * np.cos(t)], [py - 12 * np.sin(t), py + 12 * np.sin(t)], color="#5a4a3a", lw=1.6, zorder=8)
for p in [(640, 650), (770, 615), (830, 700), (730, 800)]:
    windmill(*p)
# 岩場
for _ in range(70):
    px, py = rng.normal(880, 38), rng.normal(505, 30)
    ax.add_patch(Polygon([(px, py - 4), (px + 5, py + 3), (px - 5, py + 3)], fc="#8d8a83", ec="#4d4a44", lw=0.5, zorder=3))
# 崖（東の海岸と渓谷の縁）
cs = ax.contour(x, y, q, levels=[0.985], alpha=0)
for seg in cs.allsegs[0]:
    for k in range(0, len(seg), 6):
        px, py = seg[k]
        if px > 760:
            nx, ny = px - 500, py - 495; L = np.hypot(nx, ny)
            ax.plot([px, px + 9 * nx / L], [py, py + 9 * ny / L], color="#4d4a44", lw=1, zorder=3)
for t in np.linspace(0, 0.999, 70):
    i = int(t * (len(gorge) - 1)); f = t * (len(gorge) - 1) - i
    (x1, y1), (x2, y2) = gorge[i], gorge[i + 1]
    px, py = x1 + (x2 - x1) * f, y1 + (y2 - y1) * f
    nx, ny = -(y2 - y1), (x2 - x1); L = np.hypot(nx, ny); nx, ny = nx / L, ny / L
    for s in (-1, 1):
        ax.plot([px + s * nx * 30, px + s * nx * 22], [py + s * ny * 30, py + s * ny * 22], color="#4d4a44", lw=0.9, zorder=3)

# ---- ファンタジーの地形・オブジェクト ----
def floating_rock(px, py, s):
    ax.add_patch(Ellipse((px + s * 1.3, py + s * 2.2), s * 2.2, s * 0.8, fc="black", alpha=0.18, lw=0, zorder=8))   # 地面の影
    ax.add_patch(Polygon([(px - s, py), (px + s, py), (px + s * 0.2, py + s * 1.3)], fc="#7a6a55", ec="#3f352a", lw=0.8, zorder=9))
    ax.add_patch(Ellipse((px, py), s * 2.1, s * 0.75, fc="#7fc48a", ec="#3e6a3a", lw=0.8, zorder=10))

def crystal(px, py, s=1.0):
    ax.add_patch(Circle((px, py), 11 * s, fc="#8fe9ff", alpha=0.22, lw=0, zorder=8))
    for dx, hgt in [(-4, 12), (0, 17), (4, 10)]:
        ax.add_patch(Polygon([(px + dx * s - 2.2 * s, py), (px + dx * s, py - hgt * s), (px + dx * s + 2.2 * s, py)], fc="#7fdcff", ec="#2a7fa6", lw=0.6, zorder=9))

def mushrooms(px, py):
    for _ in range(14):
        mx, my = px + rng.normal(0, 14), py + rng.normal(0, 10)
        ax.add_patch(Circle((mx, my), 5, fc="#e08cff", alpha=0.25, lw=0, zorder=8))
        ax.add_patch(Circle((mx, my), 2, fc=rng.choice(["#e08cff", "#7ff0ff"]), lw=0, zorder=9))

for p, s in [((70, 200), 11), ((190, 55), 9), ((215, 185), 7), ((760, 120), 12), ((960, 230), 8)]:
    floating_rock(*p, s)
for p, s in [((815, 200), 1.0), ((905, 300), 0.9), ((850, 260), 0.8), ((930, 470), 1.0), ((845, 545), 0.8), ((110, 165), 0.8)]:
    crystal(*p, s)
mushrooms(610, 150); mushrooms(300, 175)
# 環状列石
for k in range(10):
    t = 2 * np.pi * k / 10
    ax.add_patch(Rectangle((335 + 22 * np.cos(t) - 2.5, 600 + 16 * np.sin(t) - 4), 5, 8, fc="#a7a39a", ec="#4d4a44", lw=0.6, zorder=6))
ax.add_patch(Circle((335, 600), 4, fc="#b9f3ff", ec="#4d4a44", lw=0.6, zorder=6))
# 古竜の骨
for k in range(6):
    ax.add_patch(Arc((690 + k * 13, 470), 22, 30, theta1=200, theta2=340, color="#efe9da", lw=2.2, zorder=6))
ax.plot([680, 765], [472, 470], color="#efe9da", lw=2.6, zorder=6)
ax.add_patch(Polygon([(765, 462), (790, 466), (772, 478)], fc="#efe9da", ec="#8a8270", lw=0.8, zorder=6))
# 倒れた巨木（古樹の小川にかかる自然の橋）
ax.plot([372, 410], [196, 240], color="#6b4a2a", lw=6, solid_capstyle="round", zorder=6)
# 海の岩柱と岩のアーチ
for p in [(30, 905), (55, 935), (985, 600), (965, 640), (700, 985)]:
    ax.add_patch(Circle(p, 6, fc="#8d8a83", ec="#4d4a44", lw=0.8, zorder=6))
ax.add_patch(Arc((20, 690), 40, 34, theta1=90, theta2=270, color="#8d8a83", lw=6, zorder=6))
# 湖に沈んだ柱
for p in [(110, 380), (130, 395), (205, 430), (95, 455)]:
    ax.add_patch(Circle(p, 3.2, fc="#b9b2a3", ec="#5b5547", lw=0.6, zorder=5))
# 大滝と虹
ax.add_patch(Rectangle((873, 72), 14, 26, fc="#e6f6ff", ec="#5aa6d6", lw=1.2, zorder=7))
for k, c in enumerate(["#ff6b6b", "#ffd166", "#06d6a0", "#4dabf7", "#b197fc"]):
    ax.add_patch(Arc((880, 110), 60 - k * 5, 44 - k * 4, theta1=200, theta2=340, color=c, lw=1.5, alpha=0.8, zorder=7))
# 吊り橋
ax.plot([830, 875], [178, 205], color="#6b3f1d", lw=2.4, zorder=6)
# 古樹（光をまとう巨木）
ax.add_patch(Circle((440, 118), 44, fc="#d9ffb8", alpha=0.18, lw=0, zorder=6))
ax.add_patch(Circle((440, 118), 31, fc="#244d20", ec="#d9f2c4", lw=2, zorder=6))
ax.add_patch(Circle((440, 118), 9, fc="#6b4a2a", zorder=7))
# 遺跡の小島と尖塔
ax.add_patch(Ellipse((150, 470), 50, 32, fc="#cdbf94", ec="#6f6343", lw=1, zorder=5))
ax.add_patch(Polygon([(150, 446), (158, 474), (142, 474)], fc="#8c8475", ec="#3e3a33", lw=1, zorder=6))
ax.plot([140, 150], [705, 488], color="white", lw=1.2, ls=(0, (3, 3)), zorder=5)
# 結界
ax.add_patch(Circle((250, 112), 22, fc="#b8f5ff", alpha=0.15, ec="#b8f5ff", lw=2.5, ls="--", zorder=7))
# 王都の城壁と城
wall = Ellipse((500, 878), 150, 104, fc="none", ec="#7a7468", lw=3, zorder=8)
ax.add_patch(wall)
for t in np.linspace(0, 2 * np.pi, 9)[:-1]:
    ax.add_patch(Circle((500 + 75 * np.cos(t), 878 + 52 * np.sin(t)), 4.5, fc="#d8d2c4", ec="#5a554c", lw=0.8, zorder=9))
for px in (470, 500, 530):
    ax.add_patch(Rectangle((px - 3, 928), 6, 34, fc="#8b6b4a", ec="#4a3520", lw=0.8, zorder=6))


# ---- 小さな見どころ・採取・宝箱（マップの空白を埋める） ----
POI = [  # (x, y, 名前, 種類)  種類：見=見どころ、採=採取、掘=採掘、釣=釣り、宝=宝箱
    (880, 885, "崖の灯台", "見"), (95, 905, "難破船の浜", "見"), (300, 925, "河口の漁師小屋", "見"),
    (955, 780, "海鳥の岩棚", "見"), (650, 905, "王都の牧場", "見"), (795, 930, "潮だまり", "採"),
    (360, 45, "精霊の泉", "見"), (650, 380, "木こりの野営地", "見"), (530, 740, "旅人の休憩所", "見"),
    (650, 45, "古い墓所", "見"), (60, 520, "西岸の釣り場", "釣"), (370, 830, "風化した女神像", "見"),
    (285, 300, "森の薬草", "採"), (830, 410, "崩れた見張り台", "見"), (970, 590, "海食洞", "見"),
    (500, 35, "北の岬", "見"), (45, 320, "海辺の岩場", "掘"), (610, 470, "森の入口の祠", "見"),
    (845, 805, "果樹園", "採"), (680, 235, "狩人の小屋", "見"), (290, 700, "薬草の群生地", "採"),
    (790, 40, "天空の展望台", "見"), (340, 420, "妖精の輪", "見"), (450, 445, "", "宝"), (605, 830, "", "宝"),
    (885, 62, "", "宝"), (510, 200, "光苔の採取地", "採"), (190, 925, "", "採"), (240, 820, "", "釣"),
    (560, 345, "", "釣"), (935, 380, "", "掘"), (130, 560, "", "宝"), (760, 360, "", "宝"), (55, 800, "", "採"), (395, 330, "", "採"),
]
for px, py, name, kind in POI:
    if kind == "見":
        ax.add_patch(Polygon([(px, py - 8), (px + 7, py), (px, py + 8), (px - 7, py)], fc="#9b59b6", ec="white", lw=1.3, zorder=10))
    elif kind == "宝":
        ax.add_patch(Rectangle((px - 6, py - 5), 12, 10, fc="#f1c40f", ec="#7a5a00", lw=1.2, zorder=10))
    else:
        fc = {"採": "#27ae60", "掘": "#7f8c8d", "釣": "#2e86c1"}[kind]
        ax.add_patch(Circle((px, py), 6.5, fc=fc, ec="white", lw=1.3, zorder=10))
    if name:
        txt(px, py + 17, name, 9, "#3a2a55", "normal")
# 道
roads = [
    [(500, 830), (505, 780), (492, 700), (500, 600), (500, 520), (497, 420), (502, 340), (500, 300)],
    [(500, 300), (492, 230), (470, 170), (445, 125)],
    [(545, 850), (600, 810), (650, 770), (700, 720), (760, 650), (830, 580), (875, 530)],
    [(428, 885), (380, 860), (310, 820), (215, 775), (140, 730)],
    [(500, 520), (420, 525), (330, 560), (250, 640), (150, 715)],
    [(520, 300), (600, 290), (690, 292), (765, 270), (830, 215), (860, 175)],
    [(420, 118), (330, 105), (250, 112), (150, 112)],
]
for r in roads:
    xs, ys = zip(*r)
    ax.plot(xs, ys, color="#f4e8c8", lw=4.2, solid_capstyle="round", zorder=4)
    ax.plot(xs, ys, color="#8b5a2b", lw=2.0, ls=(0, (4, 2)), zorder=5)
for bx, by, angl in [(502, 340, 0), (228, 790, 25), (765, 290, 60), (198, 645, 80)]:
    ax.add_patch(Rectangle((bx - 11, by - 4), 22, 8, angle=angl, rotation_point="center", fc="#a0522d", ec="#4a2a12", lw=1, zorder=6))

def town(px, py, label, big=False):
    s = 20 if big else 13
    ax.add_patch(Rectangle((px - s, py - s), 2 * s, 2 * s, fc="#fffdf6", ec="#333", lw=2, zorder=11))
    ax.add_patch(Polygon([(px - s * 0.6, py), (px, py - s * 0.7), (px + s * 0.6, py)], fc="#c0392b", zorder=12))
    ax.add_patch(Rectangle((px - s * 0.45, py), s * 0.9, s * 0.6, fc="#c0392b", zorder=12))
    txt(px, py + s + 18, label, 15 if big else 13)

def dungeon(px, py, label):
    ax.add_patch(Polygon([(px, py - 14), (px + 14, py + 11), (px - 14, py + 11)], fc="#222", ec="white", lw=1.5, zorder=11))
    txt(px, py + 30, label, 12)

def boss(px, py, label, c="#e67e22"):
    t = np.linspace(-np.pi / 2, 1.5 * np.pi, 11)[:-1]
    r = np.where(np.arange(10) % 2 == 0, 15, 7)
    ax.add_patch(Polygon(np.c_[px + r * np.cos(t), py + r * np.sin(t)], fc=c, ec="white", lw=1.5, zorder=11))
    txt(px, py + 28, label, 12)

def stone(px, py):
    ax.add_patch(Circle((px, py), 8, fc="#6c5ce7", ec="white", lw=1.5, zorder=11))

town(500, 878, "王都", True); town(700, 722, "農村"); town(115, 720, "湖畔の村"); town(500, 300, "森の村")
for p in [(545, 830), (725, 705), (140, 700), (525, 285), (500, 520)]:
    stone(*p)
dungeon(892, 520, "D1 ゴブリンの洞窟"); dungeon(150, 430, "D2 湖底遺跡"); dungeon(560, 112, "D3 根の迷宮")
boss(115, 115, "守護神の聖域", "#c0392b"); boss(880, 650, "キングボア"); boss(930, 205, "ミストドラゴン")

txt(175, 330, "鏡の湖", 17, "white"); txt(330, 235, "古樹の森", 17, "white"); txt(905, 340, "霧の渓谷", 16, "white")
txt(760, 565, "風車の丘", 16); txt(400, 760, "陽だまりの草原", 15); txt(440, 70, "古樹", 13)
txt(918, 58, "大滝", 12); txt(250, 80, "結界", 12); txt(500, 975, "港", 13, "white")
txt(640, 360, "渓谷川", 11, "#1f5f8b", "normal"); txt(272, 870, "湖尻川", 11, "#1f5f8b", "normal")
txt(355, 290, "古樹の小川", 10, "#1f5f8b", "normal"); txt(500, 545, "分かれ道", 11)
# 見どころ（ファンタジー要素）
txt(335, 630, "環状列石", 10, "#4a3a6a", "normal"); txt(735, 445, "古竜の骨", 10, "#4a3a6a", "normal")
txt(80, 235, "浮遊岩", 10, "#4a3a6a", "normal"); txt(760, 95, "浮遊岩", 10, "#4a3a6a", "normal")
txt(615, 180, "光る茸", 10, "#4a3a6a", "normal"); txt(960, 470, "水晶", 10, "#4a3a6a", "normal")
txt(395, 255, "倒れた巨木", 9, "#4a3a6a", "normal"); txt(60, 690, "岩のアーチ", 10, "#4a3a6a", "normal")
txt(110, 360, "沈んだ柱", 9, "#4a3a6a", "normal"); pass

for k, c in enumerate("ABCDE"):
    ax.text(k * 200 + 100, 12, c, fontsize=11, color="white", ha="center", va="center", zorder=13, alpha=0.9)
for k in range(5):
    ax.text(10, k * 200 + 100, str(k + 1), fontsize=11, color="white", ha="center", va="center", zorder=13, alpha=0.9)
for k in range(1, 5):
    ax.axvline(k * 200, color="white", lw=0.6, alpha=0.3, zorder=12); ax.axhline(k * 200, color="white", lw=0.6, alpha=0.3, zorder=12)
ax.annotate("", xy=(975, 855), xytext=(975, 900), arrowprops=dict(arrowstyle="-|>", color="white", lw=2))
txt(952, 878, "北", 12, "white")
ax.plot([30, 130], [985, 985], color="white", lw=5, zorder=13); ax.plot([30, 130], [985, 985], color="#222", lw=2.5, zorder=14)
txt(80, 965, "200m", 11, "white")

lg = fig.add_axes([0, 0, 1, 0.155]); lg.axis("off"); lg.set_xlim(0, 100); lg.set_ylim(0, 10)
items = [("town", "街・村"), ("dun", "ダンジョン入口"), ("boss", "ボス"), ("stone", "転移の石碑"),
         ("road", "道"), ("river", "川"), ("bridge", "橋"), ("tree", "森・木立"),
         ("float", "浮遊岩"), ("crystal", "水晶"), ("poi", "小さな見どころ"), ("chest", "宝箱"),
         ("gather", "採取"), ("mine", "採掘"), ("fish", "釣り"), ("contour", "等高線（20mごと）")]
for k, (kind, label) in enumerate(items):
    cx_, cy_ = 3 + (k % 4) * 25, 8.6 - (k // 4) * 2.4
    if kind == "town": lg.add_patch(Rectangle((cx_ - 0.7, cy_ - 0.8), 1.4, 1.6, fc="#fffdf6", ec="#333")); lg.add_patch(Rectangle((cx_ - 0.35, cy_ - 0.4), 0.7, 0.8, fc="#c0392b"))
    if kind == "dun": lg.add_patch(Polygon([(cx_, cy_ + 0.9), (cx_ + 0.8, cy_ - 0.7), (cx_ - 0.8, cy_ - 0.7)], fc="#222"))
    if kind == "boss": lg.plot(cx_, cy_, marker="*", ms=16, color="#e67e22")
    if kind == "stone": lg.plot(cx_, cy_, marker="o", ms=10, color="#6c5ce7")
    if kind == "road": lg.plot([cx_ - 1, cx_ + 1], [cy_, cy_], color="#8b5a2b", lw=2.5, ls=(0, (3, 2)))
    if kind == "river": lg.plot([cx_ - 1, cx_ + 1], [cy_, cy_], color="#5aa6d6", lw=4)
    if kind == "bridge": lg.add_patch(Rectangle((cx_ - 0.9, cy_ - 0.35), 1.8, 0.7, fc="#a0522d", ec="#4a2a12"))
    if kind == "tree": lg.plot(cx_, cy_, marker="o", ms=10, color="#2f5a2a")
    if kind == "float": lg.add_patch(Ellipse((cx_, cy_ + 0.2), 1.8, 0.8, fc="#7fc48a", ec="#3e6a3a")); lg.add_patch(Polygon([(cx_ - 0.8, cy_), (cx_ + 0.8, cy_), (cx_, cy_ - 1)], fc="#7a6a55"))
    if kind == "crystal": lg.add_patch(Polygon([(cx_ - 0.4, cy_ - 0.8), (cx_, cy_ + 0.9), (cx_ + 0.4, cy_ - 0.8)], fc="#7fdcff", ec="#2a7fa6"))
    if kind == "mill": lg.plot([cx_ - 0.7, cx_ + 0.7], [cy_ - 0.7, cy_ + 0.7], color="#5a4a3a", lw=2); lg.plot([cx_ - 0.7, cx_ + 0.7], [cy_ + 0.7, cy_ - 0.7], color="#5a4a3a", lw=2)
    if kind == "poi": lg.add_patch(Polygon([(cx_, cy_ + 0.9), (cx_ + 0.7, cy_), (cx_, cy_ - 0.9), (cx_ - 0.7, cy_)], fc="#9b59b6"))
    if kind == "chest": lg.add_patch(Rectangle((cx_ - 0.6, cy_ - 0.5), 1.2, 1, fc="#f1c40f", ec="#7a5a00"))
    if kind == "gather": lg.plot(cx_, cy_, marker="o", ms=10, color="#27ae60")
    if kind == "mine": lg.plot(cx_, cy_, marker="o", ms=10, color="#7f8c8d")
    if kind == "fish": lg.plot(cx_, cy_, marker="o", ms=10, color="#2e86c1")
    if kind == "contour": lg.plot([cx_ - 1, cx_ + 1], [cy_, cy_], color="#3b2f20", lw=0.8, alpha=0.6)
    lg.text(cx_ + 1.8, cy_, label, fontsize=13, va="center")
fig.savefig("map-01-suifu-terrain.png", dpi=100)

for nm, (px, py) in {"王都": (500, 878), "農村": (700, 722), "湖畔の村": (115, 720), "森の村": (500, 300), "古樹": (440, 118),
                     "聖域": (115, 115), "D1": (892, 520), "大滝": (880, 85), "D2島": (150, 470), "港": (500, 945)}.items():
    print(nm, "陸" if land[py, px] else "海", "湖" if lake[py, px] else "", round(float(h[py, px])))

feats = [(500,878),(700,722),(115,720),(500,300),(892,520),(150,450),(560,112),(115,115),(880,650),(930,205),(500,520),
 (440,118),(250,112),(880,85),(335,600),(730,470),(610,150),(300,175),(390,220),(110,400),(20,690),(70,200),(190,55),(215,185),(760,120),(960,230),
 (815,200),(905,300),(850,260),(930,470),(845,545),(640,650),(770,615),(830,700),(730,800),(400,700),(600,610),(430,610),(185,600),(502,340),(228,790),(765,290),(198,645),(500,945)]
feats += [(p[0], p[1]) for p in POI]
Fa = np.array(feats)
gy_, gx_ = np.mgrid[0:1000:10, 0:1000:10]
m = land[gy_, gx_] & ~lake[gy_, gx_]
P = np.c_[gx_[m], gy_[m]]
d = np.min(np.hypot(P[:, None, 0] - Fa[None, :, 0], P[:, None, 1] - Fa[None, :, 1]), axis=1)
print("空白の最大（単位）", round(float(d.max())), "200m以上離れた陸地の割合", round(float((d > 100).mean()), 3))
print("最も遠い地点", P[np.argsort(-d)[:5]].tolist())
