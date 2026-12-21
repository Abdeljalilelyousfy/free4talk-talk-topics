"""Draws talk-topics/icon.png (48x48): a speech bubble on a blue rounded square."""
import struct, zlib, math, os

S, SS = 48, 4  # size, supersampling
W = S * SS

def inside_rrect(x, y, x0, y0, x1, y1, r):
    cx = min(max(x, x0 + r), x1 - r); cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r and x0 <= x <= x1 and y0 <= y <= y1

def in_tri(px, py, a, b, c):
    def s(p, q, r): return (p[0]-r[0])*(q[1]-r[1]) - (q[0]-r[0])*(p[1]-r[1])
    d1, d2, d3 = s((px,py),a,b), s((px,py),b,c), s((px,py),c,a)
    return not ((d1<0 or d2<0 or d3<0) and (d1>0 or d2>0 or d3>0))

def color_at(x, y):  # x, y in icon units (0..48)
    if not inside_rrect(x, y, 0, 0, 48, 48, 11):
        return None
    t = (x + y) / 96  # gradient
    bg = (int(79 + (123-79)*t), int(107 + (92-107)*t), 255)
    bubble = inside_rrect(x, y, 8, 10, 40, 32, 9) or in_tri(x, y, (14, 30), (22, 30), (12, 39))
    if bubble:
        for dx in (16, 24, 32):  # three dots
            if (x - dx) ** 2 + (y - 21) ** 2 <= 2.8 ** 2:
                return (79, 107, 255)
        return (255, 255, 255)
    return bg

rows = []
for py in range(S):
    row = bytearray([0])
    for px in range(S):
        acc = [0, 0, 0, 0]
        for sy in range(SS):
            for sx in range(SS):
                c = color_at(px + (sx + .5) / SS, py + (sy + .5) / SS)
                if c:
                    acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; acc[3] += 1
        n = SS * SS
        a = acc[3]
        row += bytes([acc[0] // a, acc[1] // a, acc[2] // a, 255 * a // n] if a else [0, 0, 0, 0])
    rows.append(bytes(row))

def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', S, S, 8, 6, 0, 0, 0)) \
    + chunk(b'IDAT', zlib.compress(b''.join(rows), 9)) + chunk(b'IEND', b'')
out = os.path.join(os.path.dirname(__file__), '..', 'talk-topics', 'icon.png')
open(out, 'wb').write(png)
print('wrote', os.path.abspath(out), len(png), 'bytes')
