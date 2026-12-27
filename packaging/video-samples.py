"""Build the three original, silent Studio clips. No input assets or network.
Run with Python 3, NumPy, Pillow and FFmpeg/libx264. The app uses only the
resulting local files, including on devices without a video encoder.
"""
import base64
import math
import random
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'frontend/src/features/video/samples'
W, H = 512, 640
RATE, SECONDS = 24, 3
TAU = math.tau
sin, cos = math.sin, math.cos


def gradient(stops):
    y = np.arange(H)
    rows = np.stack([np.interp(y, list(stops), channel)
                     for channel in zip(*stops.values())], axis=-1)
    return np.tile(rows[:, None, :], (1, W, 1)).astype(np.float32)


def image(rgb):
    return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))


def crossing(t):
    # Haze, three ridgelines and a travelling wake. The sail leans with
    # the slope of the swell while the hull rises and falls.
    sea = 321
    sun = 320 - 28*t
    plate = gradient({
        0: (99, 97, 169), 140: (246, 133, 121), 280: (255, 194, 118),
        sea: (254, 215, 154), sea+1: (175, 102, 140),
        405: (117, 91, 145), H: (32, 44, 93),
    })
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    glow = np.exp(-((x-sun)**2+(y-271)**2)/29000)
    plate += glow[:, :, None] * [47, 41, 19]
    foam = np.exp(-((x-sun-17*sin(t*TAU))/(82+16*np.sin(.23*y+t*TAU)))**2)
    plate[sea:] += (foam[sea:] * np.exp(-(y[sea:]-sea)/135))[:, :, None] * [92, 54, 12]
    frame = image(plate)
    draw = ImageDraw.Draw(frame)
    draw.ellipse((sun-94, 133+21*t, sun+94, 321+21*t), '#fff2bb')
    for j, colour in enumerate(['#c07681', '#875575', '#513e70']):
        points = [(0, sea)]
        for i in range(W):
            a = i + t*35*(j+1)
            level = 268+j*19+37*sin(a/108+j*.52)+13*sin(.042*a)+4*sin(.121*a)
            points.append((i, min(sea, level)))
        draw.polygon(points+[(W, sea)], fill=colour)
    for j in range(5):
        bx = 31+183*t+j*18
        by = 171-27*sin(t*2+j*.7)-j*6
        dy = 4*sin(20*t+j*2)
        draw.line([(bx-7, by+dy), (bx-3, by-1), (bx, by+1),
                   (bx+4, by-2), (bx+8, by+dy)], '#603959', 2)
    rng = random.Random(293)
    for i in range(117):
        yy = sea+1+int(316*rng.random()**2)
        xx = sun+rng.gauss(0, 55)+12*sin(yy*3+t*6)
        length = 1+(18+13*sin(t*7+i))*rng.random()
        draw.line([(xx-length, yy), (xx+length, yy)],
                  '#ffcf8d' if i % 3 else '#ffa37c', 1+(yy-sea)//117)
    for depth in (15, 29, 70, 121, 178, 214, 259, 301):
        for j in range(5):
            xx = (j*171+depth*4-51*t) % 760 - 125
            yy = sea+depth
            draw.line([(xx+u, yy+depth*.021*sin((xx+u)*.04+4*t))
                       for u in range(0, 94, 3)], '#696298', 1+depth//125)
    phase = 4*math.pi*t
    xx, yy = 111+262*t, 392+5*sin(phase)
    # Broken reflection on the water.
    for i in range(24):
        width = 60*(1-i/26)
        xx0 = xx+7*sin(i+phase)
        draw.line([(xx0-width, yy+5*i), (xx0+width*.58, yy+5*i)], '#985b7c', 3)
    angle = .048*cos(phase)
    def shape(coords, colour):
        draw.polygon([(xx+x*cos(angle)-y*sin(angle), yy+y*cos(angle)+x*sin(angle))
                      for x, y in coords], fill=colour)
    shape([(-73,-20), (82,-20), (53,0), (-55,0)], '#292b58')
    shape([(-70,-16),(75,-16),(70,-13),(-68,-13)], '#f37a5c')
    shape([(3,-212), (7,-212), (7,-15), (3,-15)], '#4b3459')
    shape([(0,-199), (-38,-139), (-65,-83), (-78,-29), (0,-29)], '#fff4d8')
    shape([(0,-193), (-22,-130), (-39,-34), (0,-29)], '#ffd7a0')
    shape([(11,-174), (12,-31), (80,-31)], '#f16249')
    shape([(11,-145), (54,-39), (11,-34)], '#ff9e68')
    shape([(4,-212), (-29,-202+3*sin(phase)), (4,-195)], '#ec5342')
    draw.line([(xx-110, yy+2), (xx-54, yy-2), (xx+57, yy), (xx+72, yy-4)], '#ffbc91', 3)
    return frame


def sphere(frame, cx, cy, radius, base, spin, stripes=False):
    # Orthographic sphere normals and two studio lights. The band belongs to
    # the rotating object and follows its surface through the silhouette.
    r = round(radius)
    y, x = np.mgrid[-r:r+1, -r:r+1].astype(np.float32)/r
    z = np.sqrt(np.maximum(0, 1-x*x-y*y))
    diffuse = np.maximum(0, -.38*x-.78*y+.49*z)
    top = np.maximum(0, -.32*x-.56*y+.763*z)
    rim = np.maximum(0, .84*x+.18*y+.51*z)
    colour = np.full(x.shape+(3,), base, dtype=np.float32)
    if stripes:
        axis = (.69*cos(spin))*x+(.69*sin(spin))*y+.724*z
        band = np.abs(axis-.26)
        colour[band < .25] = [255, 250, 223]
        colour[band < .16] = base
    rgb = colour*(.53+.58*diffuse[:,:,None])
    rgb += (top**31)[:,:,None]*[77, 73, 70]
    rgb += (rim**13)[:,:,None]*[45, 39, 54]
    rgb += ((1-z)**3)[:,:,None]*[46, 46, 60]
    mask = Image.fromarray(np.clip((1-x*x-y*y)*r*135+82, 0, 255).astype(np.uint8))
    frame.paste(image(rgb), (round(cx)-r, round(cy)-r), mask)


def orbit(t):
    # The satellite orbits are circles in three tilted planes, projected
    # along z. Draw the rear arcs and satellites before the central globe.
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    field = np.exp(-((x-231)**2+(y-290)**2)/72000)
    frame = image([6, 11, 33]+field[:,:,None]*[30, 46, 86])
    draw = ImageDraw.Draw(frame)
    rng = random.Random(80)
    for j in range(76):
        x0 = rng.randrange(W)
        y0 = rng.randrange(H)
        draw.ellipse((x0-1, y0-1, x0+1, y0+1), '#92bad3' if j%4 else '#f8d3a6')
    tracks = [(236, -.38, (50, 205, 199), 22), (213, .98, (243, 122, 96), 34),
              (247, -1.34, (244, 209, 154), 15)]
    phase = TAU*(t+.02)
    for front in (False, True):
        if front:
            sphere(frame, 256, 316, 116, (238, 158, 70), phase, True)
        objects = []
        for i, (radius, theta, colour, size) in enumerate(tracks):
            angle = theta
            def project(a):
                u, v = radius*cos(a), radius*sin(a)*(.31+.05*i)
                return (256+u*cos(angle)-v*sin(angle), 316+u*sin(angle)+v*cos(angle))
            start = 0 if front else math.pi
            draw.line([project(start+math.pi*j/152) for j in range(153)],
                      '#b2e2ff' if front else '#5775a8', 2)
            a = phase+i*1.9
            if front == (sin(a) >= 0):
                objects.append((radius*sin(a), project(a), colour, size))
        for z, centre, colour, size in sorted(objects):
            sphere(frame, *centre, size*(1+z/980), colour, phase)
    return frame


def relay(t):
    # Staggered, gravity-driven bounces with contact shadows and striped
    # enamel spheres on three cylindrical plinths.
    plate = gradient({0:(54,151,143), 348:(167,224,205), 506:(222,245,211), H:(157,197,165)})
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    plate -= np.maximum(0, (x-275)/200)[:,:,None]*[23, 24, 13]
    balls = [(84, 510, 170, (239, 96, 62)), (256, 436, 245, (81, 86, 195)),
             (428, 487, 226, (250, 169, 58))]
    for i, (cx, floor, height, colour) in enumerate(balls):
        xx, yy = (x-cx)/76, (y-floor)/21
        top = xx**2+yy**2 <= 1
        side = (np.abs(xx)<=1) & (yy>0)
        shadow = np.exp(-((x-cx-35)/108)**2-((y-621)/28)**2)
        plate -= shadow[:,:,None]*[45, 40, 32]
        light = (1-.17*np.maximum(0,xx+.15)-.04*xx**2)
        plate[side] = light[side,None]*[240, 224, 192]
        plate[top] = [255, 242, 213]
        u = (t*2+i/3) % 1
        lift = 4*height*u*(1-u)
        falloff = np.exp(-((x-cx-13)/51)**2-((y-floor)/13)**2)
        plate[top] -= falloff[top,None]*[135, 122, 114]/(1+lift/49)
    frame = image(plate)
    for i, (cx, floor, height, colour) in enumerate(balls):
        u = (t*2+i/3) % 1
        lift = 4*height*u*(1-u)
        sphere(frame, cx, floor-65-lift, 65, colour, t*TAU*(1 if i==1 else -1)+i, True)
    return frame


def encode(scene):
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp)/'scene.mp4'
        command = ['ffmpeg', '-loglevel', 'error', '-f', 'rawvideo', '-s', f'{W}x{H}',
                   '-pix_fmt', 'rgb24', '-framerate', str(RATE), '-i', '-', '-an',
                   '-map_metadata', '-1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                   '-profile:v', 'main', '-threads', '1', '-preset', 'slow', '-crf', str({crossing: 32, orbit: 32, relay: 32}[scene]),
                   '-g', str(RATE), '-movflags', '+faststart', str(dest)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
            for n in range(RATE*SECONDS):
                process.stdin.write(scene(n/(RATE*SECONDS)).tobytes())
            process.stdin.close()
            if process.wait() != 0:
                raise RuntimeError('Encoding failed')
        data = base64.b64encode(dest.read_bytes()).decode()
    module = "// Generated by packaging/video-samples.py\nexport default '" + data + "'\n"
    if len(module) > 120000:
        raise RuntimeError('Generated file exceeds sample budget: ' + str(len(module)))
    (OUT/(scene.__name__+'.ts')).write_text(module)
    print(scene.__name__, len(module))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for sample in (crossing, orbit, relay):
        encode(sample)
