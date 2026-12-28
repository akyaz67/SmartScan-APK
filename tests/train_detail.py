"""Fit a piecewise linear detail restorer on synthetic strokes. Print JSON for scan-filters.js."""
import numpy as np
import json
rng = np.random.default_rng(89)
x, y = np.meshgrid(np.arange(-4,5),np.arange(-4,5))
a = rng.uniform(0,np.pi,(24000,1,1))
dist = np.abs(x*np.cos(a)+y*np.sin(a)+rng.uniform(-4,4,a.shape))
ink = np.clip(rng.uniform(1,4,a.shape)-dist,0,1)
ink[:15000]=0
paper = rng.uniform(170,255,a.shape)
clean = paper-ink*(paper-rng.uniform(0,145,a.shape))
def cross(im):
    return sum(np.roll(im,step,axis) for step in [-1,1] for axis in [1,2])/4
blur = clean.copy()
for _ in range(3):
    amount = rng.uniform(.2,.7,a.shape)
    blur += amount*(cross(blur)-blur)
blur += rng.normal(0,3,blur.shape)
d = (blur-cross(blur))[:,4,4]
target = (clean-blur)[:,4,4]
bucket = np.minimum(15,np.abs(d).astype(int)//2)
gains=[]
for i in range(16):
    mask = bucket==i
    gains.append(round(float(d[mask]@target[mask]/(d[mask]@d[mask]+1)),3))
print(json.dumps(gains))
