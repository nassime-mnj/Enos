import sys, os
import numpy as np
from PIL import Image
P,S,T=sys.argv[1:]
sys.path.insert(0,T)
from sombre2 import flood_border, components, bbox, rgba
im0=Image.open(P).convert("RGB")
ROWS={"b":(20,150,920,365),"w":(20,372,920,582)}        # orange = Noirs (haut de la planche), bleu = Blancs
for c,box in ROWS.items():
  im=im0.crop(box); s=np.array(im).astype(float)
  d=np.sqrt(((s-np.array([20,26,41.]))**2).sum(-1))
  body=~flood_border(d<16, seed=d<10)
  keep=np.zeros_like(body)
  for cc in components(body):
    ys=np.nonzero(cc)[0]
    if cc.sum()>40 and ys.min()>0: keep|=cc               # rien qui touche le haut (écusson de la bannière)
  col=keep.sum(0); cuts=[]
  for lo,hi in ((190,215),(340,370),(470,520),(640,680),(770,805)):
    cuts.append(lo+int(np.argmin(col[lo:hi])))
  edges=[0]+cuts+[keep.shape[1]]
  for i,k in enumerate("kqbnrp"):
    x0,x1=edges[i],edges[i+1]
    m=np.zeros_like(keep); m[:,x0:x1]=keep[:,x0:x1]
    comps=components(m); big=max(cc.sum() for cc in comps)
    m2=np.zeros_like(m)
    for cc in comps:
      if cc.sum()>0.03*big: m2|=cc
    bb=bbox(m2)
    rgba(im,m2).crop((max(0,bb[0]-2),max(0,bb[1]-2),bb[2]+2,bb[3]+2)).save(f"{S}/{c}{k}.png")
    print(c,k,tuple(int(v) for v in bb))
