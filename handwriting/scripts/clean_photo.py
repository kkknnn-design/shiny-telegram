"""Turn a phone photo of a handwritten paper page into a clean natural sample (white page, black ink).

  python clean_photo.py PHOTO.jpg assets/natural/NAME.jpg [--body 20]

What it removes: uneven lighting / shadows, the printed grid or ruled lines, show-through from the
other side of the sheet, specks, and anything touching the photo edge (desk, the page underneath).
Ink comes out solid black: light pen pressure and thin connectors would otherwise be faint grey,
and render.py's even_pen() thresholds them away (letters fell apart into dots, б lost its top).
The page is rescaled so the letter bodies are about --body px tall, the size the segmenter
(natural_words.py) is tuned for (the notes-app screenshots measure 17-20 px).
"""
import argparse
import cv2
import numpy as np


def ink_darkness(im):
    """0 = paper .. 1 = ink, with the lighting evened out (photo divided by its blurred paper colour)."""
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)
    bg = cv2.GaussianBlur(cv2.dilate(g, np.ones((25, 25), np.uint8)), (0, 0), 15)
    return 1 - np.clip(g / np.maximum(bg, 1), 0, 1)


def grid_lines(d):
    """Grid/ruled lines are long, straight and faint: find them with long thin openings.
    Returns (horizontal, vertical) masks, slightly widened."""
    weak = (d > 0.15).astype(np.uint8)
    h = cv2.morphologyEx(weak, cv2.MORPH_OPEN, np.ones((1, 45), np.uint8))
    v = cv2.morphologyEx(weak, cv2.MORPH_OPEN, np.ones((45, 1), np.uint8))
    k = np.ones((3, 3), np.uint8)
    return cv2.dilate(h, k) > 0, cv2.dilate(v, k) > 0


def clean(im, lo=0.32, hi=0.5, sure=0.6, body=20.0):
    d = ink_darkness(im)
    gh, gv = grid_lines(d)
    grid = gh | gv
    d = d.copy()
    d[grid & (d < sure)] = 0                              # grid off; dark pen ink crossing it stays
    a = np.clip((d - lo) / (hi - lo), 0, 1)              # faint grey pen -> solid black
    # a stroke crossing a grid line lost a few pixels there: bridge across the line only
    a = np.where(gh, np.maximum(a, cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((7, 1), np.uint8))), a)
    a = np.where(gv, np.maximum(a, cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((1, 7), np.uint8))), a)
    # keep only blobs with some clearly dark ink (drops show-through, grid crossings, specks)
    m = (a > 0.3).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    strong = np.bincount(lab[d > sure], minlength=n)
    H, W = m.shape
    keep = np.zeros(n, bool)
    for i in range(1, n):
        x, y, w, h, area = st[i]
        edge = x <= 2 or y <= 2 or x + w >= W - 2 or y + h >= H - 2      # desk, the page underneath
        keep[i] = not edge and area >= 12 and strong[i] >= 6
    a = a * cv2.dilate(keep[lab].astype(np.uint8), np.ones((3, 3), np.uint8))
    # letter-body height of the page: median over word-sized blobs
    words = cv2.dilate((a > 0.3).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_RECT, (21, 7)))
    n, lab, st, _ = cv2.connectedComponentsWithStats(words, 8)
    hs = []
    for i in range(1, n):
        x, y, w, h, _ = st[i]
        if w < 4 * h:                                     # short blobs: body height is unreliable
            continue
        p = (a[y:y + h, x:x + w] > 0.3).sum(1)
        band = np.where(p >= 0.35 * p.max())[0]
        hs.append(band[-1] - band[0] + 1)
    s = body / float(np.median(hs)) if hs else 1.0
    a = cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return (255 * (1 - a)).astype(np.uint8), s, (np.median(hs) if hs else None)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--body", type=float, default=20.0)
    ap.add_argument("--lo", type=float, default=0.32, help="faintest pen ink kept (0..1 darkness)")
    ap.add_argument("--hi", type=float, default=0.5, help="darkness that maps to solid black")
    args = ap.parse_args()
    out, s, bh = clean(cv2.imread(args.src), args.lo, args.hi, body=args.body)
    cv2.imwrite(args.dst, out, [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(f"{args.dst}: body {bh} px -> scale {s:.3f}, size {out.shape[1]}x{out.shape[0]}")
