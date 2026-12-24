"""Packs ambientCG Grass005 (2K JPG, CC0) for the Wimbledon court: lawn_n = slope in RG, sky light in B; lawn_c = colour around mid grey.
Usage: blender -b -P lawn.py -- <folder with the JPGs> <out folder>"""
import numpy as np, subprocess, sys
D,O=sys.argv[-2:]; N=2048
def rd(n): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{D}/Grass005_2K-JPG_{n}.jpg','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout,np.uint8).reshape(N,N,3)/255.
def wr(a,n,q):
    subprocess.run(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{N}x{N}','-i','-',f'{O}/{n}.png'],input=(np.clip(a,0,1)*255+.5).astype(np.uint8).tobytes(),check=True)
    subprocess.run(['cwebp','-quiet','-q',str(q),'-sharp_yuv',f'{O}/{n}.png','-o',f'{O}/{n}.webp'],check=True)
c=rd('Color')**2.2; c=c/c.mean((0,1))*.5; wr(c,'lawn_c',42)
n=rd('NormalGL')*2-1; ao=rd('AmbientOcclusion')[...,0]; xy=n[...,:2]-n[...,:2].mean((0,1))
wr(np.dstack([xy*.5+.5,.744+(ao-ao.mean())*.85]),'lawn_n',38)
print(c.std((0,1)),xy.std((0,1)),ao.std())
