"""Build the three original, silent Verso clips. No input assets or network.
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

OUT = Path(__file__).resolve().parents[2] / 'frontend/src/features/video/samples'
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
    # Lighthouse and a path of light on the headland. Match the horizontal
    # parallax of the nearest ridge so its silhouette stays anchored.
    head = 480-105*t
    draw.polygon([(head-80,323),(head,294),(head+140,269),(560,333)], '#392f52')
    draw.polygon([(head-6,302),(head-3,268),(head+3,268),(head+6,302)], '#edaa83')
    draw.rectangle((head-4,264,head+4,269), '#ffefbc')
    draw.polygon([(head-7,264),(head,259),(head+7,264)], '#392f52')
    draw.line((head-6,270,head+6,270), '#392f52', 2)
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
    # Translucent panels, halyards, stitching and a cabin that follow
    # the same roll and heave as the keel.
    for j in range(1,6):
        shape([(1,-197+26*j),(-12*j,-195+27*j),(-12*j,-194+27*j),(1,-196+26*j)], '#edbc86')
    shape([(-26,-29),(25,-29),(40,-20),(-39,-20)],'#f9d1a5')
    for j in (-18,-5,8,21):
        shape([(j-4,-26),(j+3,-26),(j+3,-23),(j-4,-23)],'#392f52')
    shape([(4,-201),(82,-22),(81,-22),(3,-201)],'#784550')
    shape([(2,-202),(-80,-26),(-81,-26),(1,-202)],'#884952')
    shape([(-65,-10),(62,-10),(61,-8),(-64,-8)],'#a36454')
    shape([(4,-212), (-29,-202+3*sin(phase)), (4,-195)], '#ec5342')
    draw.line([(xx-110, yy+2), (xx-54, yy-2), (xx+57, yy), (xx+72, yy-4)], '#ffbc91', 3)
    return frame


def sphere(frame, cx, cy, radius, base, spin, stripes=False):
    # Orthographic sphere normals and two studio lights. The band belongs to
    # the rotating object and follows its surface through the silhouette.
    # Project fractional centres and radii instead of rounding every orbit.
    # The extra pixel leaves space for the antialiased silhouette.
    r = math.ceil(radius)+1
    y, x = np.mgrid[-r:r+1, -r:r+1].astype(np.float32)
    x = (x+round(cx)-cx)/radius
    y = (y+round(cy)-cy)/radius
    z = np.sqrt(np.maximum(0, 1-x*x-y*y))
    diffuse = np.maximum(0, -.38*x-.78*y+.49*z)
    top = np.maximum(0, -.32*x-.56*y+.763*z)
    rim = np.maximum(0, .84*x+.18*y+.51*z)
    colour = np.full(x.shape+(3,), base, dtype=np.float32)
    # Planet bands turn on the sphere itself, using the surface normal
    # for both longitude and latitude. The lit edge has a thin atmosphere.
    if stripes and radius > 100:
        latitude = -.34*x+.94*y
        angle = np.arctan2(.94*x+.34*y, z)+spin
        cloud = latitude+.020*np.sin(4*angle+8*latitude)+.007*np.sin(12*angle-34*latitude)
        wave = (.58*np.cos(19*cloud) + .32*np.sin(42*cloud) + .13*np.sin(132*cloud))
        colour += wave[:,:,None]*[35, 58, 56]
        colour -= np.exp(-((cloud-.17)/.08)**2)[:,:,None]*[69, 84, 46]
        rgb = colour*(.13+.9*np.maximum(0,-.80*x-.46*y+.39*z)[:,:,None])
        rgb += np.power(1-z,2.1)[:,:,None]*[82, 83, 96]
        rgb += np.maximum(0,x)[:,:,None]*[0, 8, 22]
    else:
        if stripes:
            axis = (.69*cos(spin))*x+(.69*sin(spin))*y+.724*z
            band = np.abs(axis-.26)
            colour[band < .16] = [186, 124, 59]
            colour[band < .10] = [244, 207, 140]
            colour[band < .073] = base
        rgb = colour*(.33+.72*diffuse[:,:,None])
        rgb += (top**23)[:,:,None]*[65, 61, 58]
        rgb += (top**95)[:,:,None]*[32, 32, 31]
        rgb += (rim**13)[:,:,None]*[66, 51, 45]
        rgb += ((1-z)**3)[:,:,None]*[46, 46, 60]
    mask = Image.fromarray(np.clip((1-x*x-y*y)*r*135+82, 0, 255).astype(np.uint8))
    frame.paste(image(rgb), (round(cx)-r, round(cy)-r), mask)


def orbit(t):
    # The satellite orbits are circles in three tilted planes, projected
    # along z. Draw the rear arcs and satellites before the central globe.
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    field = np.exp(-((x-231)**2+(y-290)**2)/72000)
    dust = np.exp(-((y-142-.72*x+20*np.sin(x/80))/90)**2)
    frame = image([5, 9, 19]+field[:,:,None]*[18, 35, 51]+dust[:,:,None]*[29, 18, 22])
    draw = ImageDraw.Draw(frame)
    rng = random.Random(80)
    for j in range(226):
        x0 = rng.randrange(W)
        y0 = rng.randrange(H)
        draw.point((x0,y0),'#89acbd' if j%4 else '#f8d3a6')
        if not j%27:
            draw.line((x0,y0-3,x0,y0+3),'#9ba4ad')
            draw.line((x0-2,y0,x0+2,y0),'#f7e8cd')
    tracks = [(236, -.38, (50, 205, 199), 22), (213, .98, (243, 122, 96), 34),
              (247, -1.34, (244, 209, 154), 15)]
    phase = TAU*(t+.02)
    for front in (False, True):
        if front:
            sphere(frame, 256, 316, 116, (241, 170, 117), phase*.25, True)
        objects = []
        for i, (radius, theta, colour, size) in enumerate(tracks):
            angle = theta
            def project(a):
                u, v = radius*cos(a), radius*sin(a)*(.31+.05*i)
                return (256+u*cos(angle)-v*sin(angle), 316+u*sin(angle)+v*cos(angle))
            start = 0 if front else math.pi
            draw.line([project(start+math.pi*j/152) for j in range(153)],
                      '#e1cdb7' if front else '#546674', 1)
            a = phase+i*1.9
            if front == (sin(a) >= 0):
                objects.append((radius*sin(a), project(a), colour, size))
        for z, centre, colour, size in sorted(objects):
            sphere(frame, *centre, size*(1+z/980), colour, phase)
    return frame


def relay(t):
    # Staggered, gravity-driven bounces with contact shadows and striped
    # enamel spheres on three cylindrical plinths.
    plate = gradient({0:(15,40,47), 348:(49,84,80), 506:(112,142,125), H:(62,95,87)})
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    plate -= np.maximum(0, (x-275)/200)[:,:,None]*[23, 24, 13]
    # Grazing diagonal light, a recessed arch and fluted travertine stands.
    arch = np.sqrt(((x-256)/210)**2+(np.minimum(0,y-258)/220)**2)
    plate += (arch < 1)[:,:,None]*[21,28,20]
    plate += np.exp(-((arch-1)/.009)**2)[:,:,None]*[57,40,18]
    plate += np.maximum(0,1-np.abs(y-.71*x-75)/136)[:,:,None]*[38,34,24]
    balls = [(84, 510, 170, (200, 72, 43)), (256, 436, 245, (18, 65, 70)),
             (428, 487, 226, (236, 163, 84))]
    for i, (cx, floor, height, colour) in enumerate(balls):
        xx, yy = (x-cx)/76, (y-floor)/21
        top = xx**2+yy**2 <= 1
        side = (np.abs(xx)<=1) & (yy>0)
        shadow = np.exp(-((x-cx-35)/108)**2-((y-621)/28)**2)
        plate -= shadow[:,:,None]*[45, 40, 32]
        grooves = np.sin(31*np.arcsin(np.clip(xx,-1,1)))
        light = (.94-.23*np.maximum(0,xx+.15)-.08*xx**2+.053*grooves)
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
                   '-profile:v', 'main', '-threads', '1', '-preset', 'veryslow', '-crf', str({crossing: 32, orbit: 29, relay: 29}[scene]),
                   '-g', str(RATE*SECONDS), '-movflags', '+faststart', str(dest)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
            for n in range(RATE*SECONDS):
                process.stdin.write(scene(n/(RATE*SECONDS)).tobytes())
            process.stdin.close()
            if process.wait() != 0:
                raise RuntimeError('Encoding failed')
        data = base64.b64encode(dest.read_bytes()).decode()
    module = "// Generated by packaging/assets/video-samples.py\nexport default '" + data + "'\n"
    if len(module) > 120000:
        raise RuntimeError('Generated file exceeds sample budget: ' + str(len(module)))
    (OUT/(scene.__name__+'.ts')).write_text(module)
    print(scene.__name__, len(module))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for sample in (crossing, orbit, relay):
        encode(sample)
