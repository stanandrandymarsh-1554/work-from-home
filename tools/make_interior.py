"""Interior textures: plank floor, weave, tile, rug, worktop. Shares helpers with make_textures.py."""
import os
here=os.path.dirname(os.path.abspath(__file__));exec(compile(open(os.path.join(here,'make_textures.py')).read().split('N=1024\n')[0],'helpers','exec'),globals())
N=1024
# plank floor, boards along X, 8 rows
g1=fft(N,3.0,1,ax=4,ay=.6);g2=fft(N,1.3,8,ax=.0+7,ay=.5);c=np.zeros((N,N,3));h=np.zeros((N,N));bh=N//8
for r in range(8):
    x=int(R.random()*N);ln=[.42,.33,.25];R.shuffle(ln)
    for l in ln:
        w=int(l*N);xs=(np.arange(x,x+w))%N;ys=np.arange(r*bh,(r+1)*bh);sx,sy=R.integers(0,N,2)
        a=np.roll(g1,(sy,sx),(0,1))[np.ix_(ys,xs)];b=np.roll(g2,(sy,sx),(0,1))[np.ix_(ys,xs)]
        yy=(ys-r*bh)[:,None]/bh;ring=.5+.5*np.sin(yy*9+a*2.6)
        base=np.array([196,154,108])*R.uniform(.86,1.07)+np.array([R.normal(0,4),0,-R.normal(0,4)])
        v=mix(np.ones(a.shape+(3,))*base,np.ones(a.shape+(3,))*base*np.array([.80,.74,.66]),ring**2*.55)+(b*5)[...,None]
        ex=np.minimum(np.arange(w),w-1-np.arange(w));ey=np.minimum(np.arange(bh),bh-1-np.arange(bh));e=np.minimum(sm(0,3.5,ex)[None,:],sm(0,3.5,ey)[:,None])
        c[np.ix_(ys,xs)]=v*(.42+.58*e)[...,None];h[np.ix_(ys,xs)]=e*2.4+b*.12+ring*.15;x+=w
save('floor',c,h,.8,82)
# linen weave
n=512;y,x=np.mgrid[0:n,0:n];p=8;t=2*np.pi/p;ov=((x//p+y//p)%2).astype(float);wv=np.where(ov>0,np.abs(np.sin(y*t/2)),np.abs(np.sin(x*t/2)))*.8+.2
nz=fft(n,1.4,6,ax=.3)+fft(n,1.4,6,ay=.3);c=col([232,232,230])*(.78+.22*wv)[...,None]+(nz*4)[...,None];save('weave',c,wv*2.2+nz*.25,.8,80)
# glazed tile 8 x 16 (running bond)
c=np.zeros((n,n,3));h=np.zeros((n,n));th=n//8
for r in range(8):
    for k in range(4):
        x0=k*128+(r%2)*64;xs=np.arange(x0,x0+128)%n;ys=np.arange(r*th,(r+1)*th);ex=np.minimum(np.arange(128),127-np.arange(128));ey=np.minimum(np.arange(th),th-1-np.arange(th));e=np.minimum(sm(1,5,ex)[None,:],sm(1,5,ey)[:,None])
        c[np.ix_(ys,xs)]=(np.array([184,180,172])*(1-e[...,None])+(np.array([236,236,230])+R.normal(0,4))*e[...,None]);h[np.ix_(ys,xs)]=e*3
save('tile',c,h+fft(n,3,1,6)*.5,.8,82)
# stone worktop
c=col([206,203,196])+(fft(n,2.4,2)*7)[...,None];sp=fft(n,.7,40);c=mix(c,col([96,92,88]),sm(1.2,2,sp)*.7);c=mix(c,col([246,244,240]),sm(1.3,2,-sp)*.7);save('stone',c,None,1,80)
# rug: bordered medallion, one repeat = whole rug
W,H=1024,680;im=Image.new('RGB',(W,H),(126,44,38));d=ImageDraw.Draw(im);cr=(222,202,166);nv=(38,52,74);oc=(196,140,66)
def dia(x,y,a,b,f): d.polygon([(x,y-b),(x+a,y),(x,y+b),(x-a,y)],fill=f)
for i,f in((0,cr),(10,nv),(22,oc),(30,nv)): d.rectangle((i,i,W-1-i,H-1-i),fill=f)
for x in range(58,W-40,48):
    for yy in(62,H-62): dia(x,yy,20,22,cr);dia(x,yy,11,13,(126,44,38));dia(x,yy,4,5,oc)
for yy in range(110,H-90,46):
    for x in(62,W-62): dia(x,yy,22,20,cr);dia(x,yy,13,11,(126,44,38));dia(x,yy,5,4,oc)
d.rectangle((94,94,W-95,H-95),fill=oc);d.rectangle((101,101,W-102,H-102),fill=(126,44,38))
for x in range(140,W-110,62):
    for k,yy in enumerate(range(136,H-110,58)): dia(x+(k%2)*31,yy,9,10,(168,86,60));dia(x+(k%2)*31,yy,4,4,cr)
for a,b,f in((300,190,cr),(286,180,nv),(236,146,oc),(226,138,(126,44,38)),(150,92,cr),(140,84,nv),(70,44,oc),(40,24,cr)): dia(W/2,H/2,a,b,f)
a=np.asarray(im.filter(ImageFilter.GaussianBlur(1.1))).astype(float);nz=np.tile(fft(1024,1.,30,ax=.4),(1,1))[:H,:];wx=np.sin(np.arange(W)*1.6)[None,:]*np.sin(np.arange(H)*1.6)[:,None];wear=fft(1024,2.8,1,14)[:H,:]
a=a*(1+.05*wx+.05*nz)[...,None];a=a*.86+np.array([176,150,124])*.14*(1+wear[...,None]*.5);Image.fromarray(np.clip(a,0,255).astype('uint8')).save(f'{O}/rug.webp',quality=82,method=6)
