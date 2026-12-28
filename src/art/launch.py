"""Seven metre day boat for Pippin Bay. blender -b -t 4 --python launch.py. CC0 1.0."""
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent))
from sculpt import baked, join, modifier, object_from


def strip(name, point, steps, lines, thickness):
    vertices, faces = [], []
    for i in range(steps + 1):
        for j in range(lines + 1):
            k = len(vertices)
            vertices.append(point(i / steps, j / lines))
            if i and j:
                faces.append((k, k-1, k-2-lines, k-1-lines))
    plank = object_from(name, vertices, faces)
    modifier(plank, 'SOLIDIFY', thickness=thickness, offset=0)
    modifier(plank, 'BEVEL', width=thickness*0.28, segments=3)
    return plank


def waist(t):
    # Fine entry, broader transom and two metres of parallel gunwale at the thwart.
    return 1.024 * (1-0.38*max(0,(0.24-t)/0.24)**2 - 0.988*max(0,(t-0.70)/0.30)**1.51)


def half(t, h, side):
    x = 6.98*(t-0.5) * (0.83+0.17*h)
    y = -0.78+1.39*h + max(0,abs(t-0.5)-0.24)**2 * (1.84 + t)*h
    z = side * waist(t) * (1-(1-h)**1.64)**0.7
    return x,y,z


def boat():
    planks = []
    for s in [-1,1]:
        for i in range(10):
            def section(t, v):
                return half(t,(i+0.004+0.992*v)/10,s)
            planks.append(strip('Clinker',section,72,2,0.04))
    for end in [0,1]:
        def cap(u,v):
            return half(end,v,2*u-1)
        planks.append(strip('End',cap,18,12,0.023))

    def rail(t, w):
        return half(t,1,2*w-1)
    planks.append(strip('Deck',rail,72,12,0.033))

    def paint(point, normal, occlusion):
        x,y,z = point
        if y > 0.597 and normal.y > 0.31:
            base = (198,120,57)
        elif y > 0.41 or 0.187 < y < 0.211:
            base = (253,239,196)
        elif y < -0.29:
            base = (36,70,81)
        else:
            base = (222,54,25)
        return tuple(c*(1-0.68*occlusion) for c in base)
    hull=join(planks)
    modifier(hull,'DECIMATE',ratio=0.43)
    baked(hull,'launch',paint,1,0.23)


def sails():
    panels=[]
    for jib in [False, True]:
        for j in range(10):
            def cloth(u, v):
                t = (j+v*0.997)/10
                span=(2.84 if jib else 3.1)*(1-0.976*t)
                x = (u*span + 0.166) * (1 if jib else -1)
                y = 1.045+(4.98 if jib else 5.25)*t + u*(0.058 if jib else 0.105)
                camber=math.sin(u*math.pi)*0.155 + 0.035*math.sin(v*math.pi)
                z=-span*camber + 0.113*u + 0.025*math.cos(5*u+t)
                return x,y,z
            panels.append(strip('Sailcloth',cloth,24,8,0.009))

    def linen(point,normal,occlusion):
        x,y,z = point
        shade = (1-0.57*occlusion)*(0.84 + 0.13*math.cos(z*4))
        dye = (249,149,24) if x<0 and 3.15<y<3.7 else (255,243,207)
        return tuple(c*shade for c in dye)
    sail=join(panels)
    modifier(sail,'DECIMATE',ratio=0.59)
    baked(sail,'sails',linen,1,0.11)


boat()
sails()
