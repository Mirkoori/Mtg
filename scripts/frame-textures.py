"""Genera le texture dello stile 'cornice metallica' (stesso principio di frame.py: mappa delle altezze + luce finta).
Uso: python3 scripts/frame-textures.py  ->  scrive tex/{metal,plate,parch}-<tema>.jpg e tex/rim-<tema>.png"""
import cv2, numpy as np, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'tex'); os.makedirs(OUT, exist_ok=True)
T = {
 'silver': dict(metal=(0.47,0.50,0.54), plate=(0.84,0.855,0.87), parch=(0.915,0.92,0.925), tint=(0.98,1.0,1.03)),
 'bronze': dict(metal=(0.55,0.40,0.24), plate=(0.92,0.84,0.68), parch=(0.95,0.90,0.80), tint=(1.04,1.0,0.94)),
 'red':    dict(metal=(0.50,0.17,0.13), plate=(0.94,0.82,0.78), parch=(0.965,0.915,0.89), tint=(1.05,0.96,0.94)),
 'gold':   dict(metal=(0.66,0.50,0.21), plate=(0.96,0.89,0.66), parch=(0.965,0.935,0.83), tint=(1.06,1.0,0.86)),
}
def pnoise(n, sc, seed):
    """rumore a piu' scale, senza giunture (ripetibile in tile)"""
    r = np.random.default_rng(seed); out = np.zeros((n, n), np.float32); tot = 0
    for s, a in sc:
        g = max(2, n // s); base = r.random((g, g)).astype(np.float32)
        big = cv2.resize(np.tile(base, (3, 3)), (3 * n, 3 * n), interpolation=cv2.INTER_CUBIC)
        out += big[n:2 * n, n:2 * n] * a; tot += a
    return out / tot
def light(Hm, k=3.0, spec_pow=36, tint=(1, 1, 1), tile=True):
    n = Hm.shape[0]
    H3 = np.tile(Hm, (3, 3)) if tile else Hm
    Hs = cv2.GaussianBlur(H3, (0, 0), 0.8)
    gx = cv2.Sobel(Hs, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(Hs, cv2.CV_32F, 0, 1, ksize=3)
    nx, ny, nz = -gx * k, -gy * k, np.ones_like(Hs); nl = np.sqrt(nx**2 + ny**2 + nz**2); nx, ny, nz = nx/nl, ny/nl, nz/nl
    L = np.array([-0.55, -0.6, 0.58]); L /= np.linalg.norm(L)
    dif = np.clip(nx*L[0] + ny*L[1] + nz*L[2], 0, 1)
    Hh = L + np.array([0, 0, 1]); Hh /= np.linalg.norm(Hh)
    spec = np.clip(nx*Hh[0] + ny*Hh[1] + nz*Hh[2], 0, 1) ** spec_pow
    ao = 1 - np.clip((cv2.GaussianBlur(H3, (0, 0), 10) - H3) * 0.9, 0, 0.65)
    curv = cv2.Laplacian(cv2.GaussianBlur(H3, (0, 0), 1.5), cv2.CV_32F); wear = np.clip(-curv * 6, 0, 1)
    c = (lambda a: a[n:2*n, n:2*n]) if tile else (lambda a: a)
    return c(dif), c(spec), c(ao), c(wear)
def save_jpg(name, col, q=82):
    cv2.imwrite(os.path.join(OUT, name), (np.clip(col, 0, 1)[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
N = 256
for name, t in T.items():
    tint = np.array(t['tint'])
    # --- metallo martellato (usato per barre e bordi)
    rng = np.random.default_rng(5)
    Hm = (pnoise(N, [(3, .4), (9, .35), (30, .25)], 1) - .5) * 0.09 * 2.0
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    for _ in range(60):                       # ammaccature
        x, y, r = rng.uniform(0, N), rng.uniform(0, N), rng.uniform(1, 3)
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                Hm -= np.exp(-((xx - x - ox)**2 + (yy - y - oy)**2) / (2*r*r)) * rng.uniform(.05, .15) * 1.5
    dif, spec, ao, wear = light(Hm, k=3.0)
    nlow = pnoise(N, [(40, .6), (120, .4)], 3); nmid = pnoise(N, [(6, .5), (14, .5)], 4)
    alb = np.ones((N, N, 3), np.float32) * np.array(t['metal']) * (0.82 + 0.3*nlow[..., None]) * (0.92 + 0.16*nmid[..., None])
    tarn = np.clip((pnoise(N, [(60, 1)], 11) - .55) * 3, 0, 1); alb *= 1 - tarn[..., None] * .25
    col = alb * (0.32 + 0.78*dif[..., None]) * ao[..., None] + spec[..., None]*.55*tint + wear[..., None]*.18*tint
    save_jpg(f'metal-{name}.jpg', col)
    # --- piastra chiara (barre del nome): stesso rilievo, albedo piu' chiaro e lucido
    alb2 = np.array(t['plate']) * (0.93 + 0.1*nmid[..., None]) * (0.95 + 0.08*nlow[..., None])
    dif2, spec2, ao2, wear2 = light(Hm * .55, k=2.2)
    col2 = alb2 * (0.45 + 0.7*dif2[..., None]) * ao2[..., None] + spec2[..., None]*.4*tint + wear2[..., None]*.1*tint
    save_jpg(f'plate-{name}.jpg', col2)
    # --- pergamena
    fib = pnoise(N, [(2, .3), (5, .3), (18, .4)], 21); st = pnoise(N, [(25, 1)], 22)
    pc = np.array(t['parch']) * (0.95 + 0.07*fib[..., None]) * (1 - np.clip(st - .68, 0, 1)[..., None] * .18)
    save_jpg(f'parch-{name}.jpg', pc)
    # --- bordo 9-slice: cornice in rilievo con filetto inciso e borchie agli angoli, centro trasparente
    S = 72; R = 18                                           # R = spessore del bordo (px immagine)
    m = np.zeros((S, S), np.uint8); cv2.rectangle(m, (0, 0), (S-1, S-1), 255, -1)
    inner = np.zeros((S, S), np.uint8); cv2.rectangle(inner, (R, R), (S-1-R, S-1-R), 255, -1)
    ring = ((m > 0) & (inner == 0)).astype(np.uint8)
    d = cv2.distanceTransform(np.pad(ring, 2, constant_values=0), cv2.DIST_L2, 5)[2:-2, 2:-2]
    d2 = cv2.distanceTransform(np.pad((inner == 0).astype(np.uint8), 2, constant_values=1)[:, :], cv2.DIST_L2, 5)[2:-2, 2:-2]
    # altezza: cupola sul bordo (dal lato esterno e dal lato interno)
    edge_out = np.minimum.reduce([np.arange(S)[None, :] * np.ones((S, 1)), (S-1-np.arange(S))[None, :] * np.ones((S, 1)), np.arange(S)[:, None] * np.ones((1, S)), (S-1-np.arange(S))[:, None] * np.ones((1, S))])
    edge_in = d2                                              # distanza dal bordo interno (dentro l'anello)
    h = np.clip(np.minimum(edge_out, R - edge_in + 0) / (R * .5), 0, 1) ** 0.6
    h = np.where(ring > 0, np.minimum(np.clip(edge_out / 5.0, 0, 1), np.clip(edge_in / 5.0, 0, 1)) ** 0.6, 0).astype(np.float32)
    ln = np.zeros((S, S), np.uint8); cv2.rectangle(ln, (6, 6), (S-7, S-7), 255, 1, cv2.LINE_AA)   # filetto inciso
    h -= cv2.GaussianBlur(ln.astype(np.float32) / 255, (0, 0), .7) * .35 * (ring > 0)
    for cx, cy in [(9, 9), (S-10, 9), (9, S-10), (S-10, S-10)]:                                  # borchie
        st_ = np.zeros((S, S), np.uint8); cv2.circle(st_, (cx, cy), 5, 255, -1, cv2.LINE_AA)
        dd = cv2.distanceTransform((st_ > 127).astype(np.uint8), cv2.DIST_L2, 5); h += np.clip(dd / 5, 0, 1) ** .6 * .9
    h += (pnoise(S, [(3, .5), (9, .5)], 7) - .5) * .12 * (ring > 0)
    dif, spec, ao, wear = light(h, k=3.2, tile=False)
    nm = pnoise(S, [(6, .5), (14, .5)], 4)
    alb = np.ones((S, S, 3), np.float32) * np.array(t['metal']) * (0.9 + 0.2 * nm[..., None])
    col = alb * (0.32 + 0.78*dif[..., None]) * ao[..., None] + spec[..., None]*.55*tint + wear[..., None]*.18*tint
    a = cv2.GaussianBlur((ring > 0).astype(np.float32), (0, 0), .5)
    rgba = np.dstack([np.clip(col, 0, 1)[..., ::-1], a]); cv2.imwrite(os.path.join(OUT, f'rim-{name}.png'), (rgba * 255).astype(np.uint8))
print('ok', sorted(os.listdir(OUT)))
