"""Generates every texture in src/tex (and the app icons). All original, procedural, tileable."""
import numpy as np, math, os
from PIL import Image, ImageDraw, ImageFilter
R=np.random.default_rng(7); O=os.path.join(os.path.dirname(__file__),'../src/tex'); P=os.path.join(os.path.dirname(__file__),'../public')
def fft(n,b,lo=0,hi=1e9,ax=1,ay=1,seed=None):
    r=np.random.default_rng(seed) if seed is not None else R
    f=np.fft.fft2(r.standard_normal((n,n)));k=np.fft.fftfreq(n)*n
    kx,ky=np.meshgrid(k,k);d=np.sqrt((kx*ax)**2+(ky*ay)**2);d[0,0]=1
    a=d**(-b/2);a[(d<lo)|(d>hi)]=0;a[0,0]=0
    x=np.real(np.fft.ifft2(f*a));return (x-x.mean())/x.std()
def blur(a,s):
    n=a.shape[0];k=np.fft.fftfreq(n);kx,ky=np.meshgrid(k,k)
    return np.real(np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*(math.pi*s)**2*(kx**2+ky**2))))
def col(c): return np.array(c,float)[None,None,:]
def mix(a,b,t): return a*(1-t[...,None])+b*t[...,None]
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def save(name,rgb,h=None,s=2.0,q=82,size=None):
    im=Image.fromarray(np.clip(rgb,0,255).astype('uint8'));
    if size: im=im.resize((size,size),Image.LANCZOS)
    im.save(f'{O}/{name}.webp',quality=q,method=6)
    if h is not None:
        dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s
        l=np.sqrt(dx*dx+dy*dy+1);nn=np.stack([-dx/l,dy/l,1/l],-1)*127.5+127.5
        im=Image.fromarray(nn.astype('uint8'))
        if size: im=im.resize((size,size),Image.LANCZOS)
        im.save(f'{O}/{name}_n.webp',quality=q,method=6)
N=1024
# asphalt
g=fft(N,0.6,60);big=fft(N,3);sp=sm(1.3,2.2,fft(N,.2,120));cr=np.abs(fft(N,2.6,3,200));crack=1-sm(0,.018,cr);crack*=sm(.6,1.4,fft(N,3,1,8))
c=col([74,75,78])+(g*7+big*4)[...,None];c=mix(c,col([138,136,130]),sp*.55);c=mix(c,col([32,32,34]),crack*.8)
save('asphalt',c,g*.35+sp*.5-crack*2,1.0,75)
# concrete
g=fft(N,1.2,20);big=fft(N,2.8,1,30);pit=sm(2.0,2.8,fft(N,.8,50));st=sm(.5,2.2,fft(N,2.4,2))
cr=np.abs(fft(N,2.7,2,150));crack=(1-sm(0,.012,cr))*sm(1.,1.8,fft(N,3,1,6))
c=col([168,166,160])+(g*5+big*7)[...,None];c=mix(c,col([128,122,110]),st*.35);c=mix(c,col([92,90,86]),pit*.5);c=mix(c,col([80,78,74]),crack*.7)
save('concrete',c,g*.25+big*.2-pit*.8-crack*2,1.0,78)
# lawn (seen from above: many thin strokes)
im=Image.new('RGB',(N*2,N*2),(48,62,24));d=ImageDraw.Draw(im)
for i in range(110000):
    t=i/110000;x,y=R.random(2)*N*2;a=R.random()*6.283;l=R.uniform(14,42);b=.45+.62*t+R.normal(0,.1);h=R.random()
    k=np.array([92,116,44]) if h<.62 else np.array([116,128,58]) if h<.9 else np.array([146,134,84])
    f=tuple(int(max(0,min(255,v*b))) for v in k);ex,ey=x+math.cos(a)*l,y+math.sin(a)*l
    for ox in (0,-N*2) if ex>N*2 else (0,N*2) if ex<0 else (0,):
        for oy in (0,-N*2) if ey>N*2 else (0,N*2) if ey<0 else (0,):
            d.line((x+ox,y+oy,ex+ox,ey+oy),fill=f,width=int(R.integers(2,5)))
c=np.asarray(im.resize((N,N),Image.LANCZOS)).astype(float);L=c.mean(-1);c=c+(fft(N,3,1,12)*5)[...,None]
save('lawn',c,L/28,1.0,72)
# dirt
g=fft(N,1.6,6);peb=sm(1.1,1.7,fft(N,.9,30,140));big=fft(N,3,1,20)
c=col([122,100,76])+(g*9+big*9)[...,None];c=mix(c,col([158,146,128]),peb*.6);save('dirt',c,g*.5+blur(peb,1.5)*2,1.,75)
# clapboard siding: 8 boards per tile, near-white so it can be tinted
y=np.arange(N)[:,None]*np.ones((1,N));bd=N/8;fy=(y%bd)/bd;gr=fft(N,1.6,4,ax=.12,ay=1);row=np.floor(y/bd).astype(int)
sh=1-sm(.93,.985,fy)*.62;hl=sm(0,.03,fy);c=col([226,227,227])*(sh*(0.9+.1*hl))[...,None]+(gr*2.6+fft(N,2.6,1,20)*2.5)[...,None]
h=fy*7-sm(.94,1,fy)*7+gr*.12
jo=np.zeros((N,N))
for r in range(8):
    x=int(R.random()*N);jo[int(r*bd):int((r+1)*bd),x:x+2]=1
c*=(1-jo*.4)[...,None];save('siding',c,h-jo*2,.9,80)
# shingles
c=np.zeros((N,N,3));h=np.zeros((N,N));rows=12;rh=N/rows
for r in range(rows):
    x=-R.random()*90;y0=int(r*rh);y1=int((r+1)*rh);first=None;cuts=[]
    w=[R.uniform(55,120) for _ in range(12)];w=np.array(w)*N/sum(w);x=R.random()*N
    for ww in w:
        xs=(np.arange(int(x),int(x+ww)+1))%N;t=R.normal(0,11);v=np.array([84,86,92])+t+R.normal(0,2.5,3);lift=R.random()*1.2
        yy=np.arange(y0,y1);f=(yy-y0)/rh
        c[np.ix_(yy,xs)]=v;h[np.ix_(yy,xs)]=(f*5+lift)[:,None];c[np.ix_(yy,xs[:3])]=v*.45;h[np.ix_(yy,xs[:3])]-=2
        x+=ww
    c[y0:y0+7]*=.5
g=fft(N,.4,80);c+=(g*9+fft(N,2.6,1,20)*4)[...,None];save('shingle',c,h+g*.35,.9,78)
# wood (pale lumber, tintable) grain runs along X
ys=np.linspace(0,1,N,endpoint=False)[:,None]*np.ones((1,N));w1=fft(N,3.2,1,ax=3.5,ay=.6);w2=fft(N,1.3,8,ax=6,ay=.5)
ring=.5+.5*np.sin(ys*2*np.pi*14+w1*3.2);fine=w2
kn=np.zeros((N,N))
for _ in range(5):
    cx,cy=R.random(2)*N;X,Y=np.meshgrid(np.arange(N),np.arange(N));dx=(X-cx+N/2)%N-N/2;dy=(Y-cy+N/2)%N-N/2;kn=np.maximum(kn,np.exp(-((dx/26)**2+(dy/16)**2)))
c=mix(np.ones((N,N,3))*col([208,172,124]),col([160,116,70]),ring**2*.6);c+=(fine*8+fft(N,2.8,1,12)*6)[...,None];c=mix(c,col([92,58,34]),kn*.85)
save('wood',c,ring*.8+fine*.35,.7,80,512)
# plywood / OSB
n=N;im=Image.new('RGB',(n,n),(170,130,80));d=ImageDraw.Draw(im)
for i in range(9000):
    x,y=R.random(2)*n;a=R.random()*3.14;l=R.uniform(16,58);w=R.uniform(6,18);b=R.uniform(.72,1.16);k=np.array([198,158,104])*b+R.normal(0,5,3);f=tuple(int(max(0,min(255,v))) for v in k)
    u=np.array([math.cos(a),math.sin(a)])*l/2;v=np.array([-math.sin(a),math.cos(a)])*w/2
    for ox in(-n,0,n):
        for oy in(-n,0,n):
            if -60<x+ox<n+60 and -60<y+oy<n+60: d.polygon([tuple(np.array([x+ox,y+oy])+s*u+t*v) for s,t in((-1,-1),(1,-.7),(1,1),(-1,.8))],fill=f)
c=np.asarray(im).astype(float)+(fft(n,1.2,20)*4)[...,None];save('osb',c,c.mean(-1)/22,.8,76,512)
# bark
b1=fft(N,2.0,5,ax=1,ay=.22);rd=np.abs(b1);h=sm(0,.9,rd);g=fft(N,1.4,20)
c=mix(np.ones((N,N,3))*col([52,43,35]),col([128,113,96]),h)+(g*8)[...,None];mo=sm(.8,2,fft(N,2.6,2));c=mix(c,col([98,108,66]),mo*.35);save('bark',c,h*6+g*.5,1.,76,512)
# metal (galvanised) + rust
g=fft(N,2.2,3);sc=fft(N,1.,20,ax=.05,ay=1)
c=col([176,178,180])+(g*5+sc*4)[...,None];save('metal',c,sc*.15+g*.1,1.,76,512)
r1=fft(N,2.3,2);r2=fft(N,1.3,14);t=sm(-.3,1.1,r1+r2*.4);c=mix(np.ones((N,N,3))*col([118,66,36]),col([72,42,28]),sm(-1,1.4,r2));c=mix(c,col([160,92,46]),sm(.6,2,fft(N,1.6,8))*.7);c=mix(col([140,138,134])*np.ones((N,N,3)),c,np.clip(t+.35,0,1))
save('rust',c,t*1.3+r2*.5,1.,76,512)
# brick
c=np.ones((N,N,3))*col([176,168,158]);h=np.zeros((N,N));rows=12;rh=N/rows;bw=N/4
for r in range(rows):
    for k in range(4):
        x0=(k+(r%2)*.5)*bw+5;xs=np.arange(int(x0),int(x0+bw-10))%N;yy=np.arange(int(r*rh)+5,int((r+1)*rh)-5);c[np.ix_(yy,xs)]=np.array([146,74,58])*R.uniform(.72,1.12)+R.normal(0,5,3);h[np.ix_(yy,xs)]=4
g=fft(N,1.2,15);c+=(g*8)[...,None];save('brick',c,blur(h,1.5)+g*.4,.9,76,512)
# ---- alpha cards
def leafpoly(kind):
    if kind=='maple':
        pts=[(0,-1),(.13,-.62),(.34,-.72),(.3,-.42),(.72,-.52),(.66,-.36),(.98,-.12),(.62,.06),(.68,.2),(.3,.22),(.1,.34),(.03,.36)]
    else:
        pts=[(0,-1),(.16,-.8),(.3,-.55),(.4,-.2),(.38,.15),(.24,.5),(.08,.75),(.02,.8)]
    return pts+[(-x,y) for x,y in reversed(pts)]
def drawleaf(d,kind,cx,cy,s,a,fill,vein,sq=1.,off=0,W=0):
    ca,sa=math.cos(a),math.sin(a);T=lambda x,y:(cx+(x*sq*ca-y*sa)*s,cy+(x*sq*sa+y*ca)*s)
    d.polygon([T(*p) for p in leafpoly(kind)],fill=fill)
    d.line([T(0,-.85),T(0,1.1)],fill=vein,width=max(1,int(s*.05)))
    if kind=='maple':
        for v in((.8,-.12),(.6,-.45),(-.8,-.12),(-.6,-.45)): d.line([T(0,.25),T(*v)],fill=vein,width=max(1,int(s*.035)))
def fixalpha(im,bg):
    a=np.asarray(im).astype(float);al=a[...,3:]/255;rgb=a[...,:3]*al+np.array(bg)*(1-al)
    # bleed leaf colour outward so mip-maps don't fringe
    return Image.fromarray(np.concatenate([rgb,a[...,3:]],-1).astype('uint8'))
S=2048;im=Image.new('RGBA',(S,S),(66,86,34,0));d=ImageDraw.Draw(im)
def twig(x,y,a,l,w):
    if l<50:return
    ex,ey=x+math.cos(a)*l,y+math.sin(a)*l;d.line((x,y,ex,ey),fill=(74,60,44,255),width=int(w));T.append((x,y,ex,ey))
    for s in(-1,1): twig(x+(ex-x)*.55,y+(ey-y)*.55,a+s*R.uniform(.5,.95),l*.62,w*.7)
    twig(ex,ey,a+R.normal(0,.22),l*.74,w*.75)
T=[];
for a in np.linspace(0,6.283,7,endpoint=False): twig(S/2,S/2,a+R.normal(0,.2),300,12)
L=[]
for x,y,ex,ey in T:
    for k in range(4):
        t=R.random();px,py=x+(ex-x)*t+R.normal(0,34),y+(ey-y)*t+R.normal(0,34)
        if (px-S/2)**2+(py-S/2)**2<(S*.455)**2: L.append((px,py))
R.shuffle(L);L=L[:1500]
for i,(x,y) in enumerate(L):
    b=.55+.55*i/len(L)+R.normal(0,.07);k=np.array([88,120,42]) if R.random()<.75 else np.array([122,140,54]);f=tuple(int(max(0,min(255,v*b))) for v in k)
    drawleaf(d,'maple',x,y,R.uniform(42,66),R.random()*6.283,f+(255,),tuple(min(255,int(v*1.25)) for v in f)+(255,),R.uniform(.5,1))
fixalpha(im.resize((1024,1024),Image.LANCZOS),(66,86,34)).save(f'{O}/leaves.webp',quality=80,method=6)
# fallen leaves atlas 2x2
im=Image.new('RGBA',(1024,1024),(170,120,40,0));d=ImageDraw.Draw(im)
for i,k in enumerate([(214,168,48),(190,98,36),(150,84,40),(176,164,62)]):
    x,y=256+512*(i%2),240+512*(i//2);drawleaf(d,'maple',x,y,205,0,k+(255,),tuple(int(v*.72) for v in k)+(255,))
a=np.asarray(im).astype(float).copy();a[...,:3]=np.clip(a[...,:3]+(fft(1024,2.4,3)*16)[...,None],0,255);fixalpha(Image.fromarray(a.astype('uint8')).resize((512,512),Image.LANCZOS),(170,120,40)).save(f'{O}/fallen.webp',quality=82)
# grass tuft card
S=1024;im=Image.new('RGBA',(S,S),(86,104,40,0));d=ImageDraw.Draw(im)
for i in range(74):
    x=R.uniform(90,S-90);H=R.uniform(.45,.97)*S;b=R.normal(0,120);w=R.uniform(9,17);k=np.array([104,128,48]) if R.random()<.8 else np.array([150,144,80]);p=[];q=[];sh=R.uniform(.7,1.1)
    for j in range(13):
        t=j/12;px=x+b*t*t;py=S-t*H;ww=w*(1-t)**.7+.8;p.append((px-ww,py));q.append((px+ww,py))
    for j in range(12):
        t=j/12;f=tuple(int(max(0,min(255,v*sh*(.5+.68*t)))) for v in k);d.polygon([p[j],p[j+1],q[j+1],q[j]],fill=f+(255,))
fixalpha(im.resize((256,256),Image.LANCZOS),(86,104,40)).save(f'{O}/tuft.webp',quality=86)
# ---- icon
S=1024;im=Image.new('RGB',(S,S));d=ImageDraw.Draw(im)
for y in range(S):
    t=y/S;d.line((0,y,S,y),fill=tuple(int(a+(b-a)*t) for a,b in zip((96,150,196),(214,226,226))))
d.rectangle((0,760,S,S),fill=(96,124,52));d.polygon([(400,S),(624,S),(560,760),(464,760)],fill=(176,172,164))
d.rectangle((212,420,812,770),fill=(74,88,108))
for y in range(440,770,30): d.line((212,y,812,y),fill=(58,70,88),width=5)
d.polygon([(150,440),(512,170),(874,440)],fill=(52,56,66));d.polygon([(262,424),(512,238),(762,424)],fill=(86,101,122))
def win(x,y,w,h,c): d.rectangle((x-12,y-12,x+w+12,y+h+12),fill=(240,240,236));d.rectangle((x,y,x+w,y+h),fill=c);d.line((x+w/2,y,x+w/2,y+h),fill=(240,240,236),width=9);d.line((x,y+h/2,x+w,y+h/2),fill=(240,240,236),width=9)
win(272,520,130,130,(255,206,112));win(622,520,130,130,(255,206,112))
d.rectangle((448,540,576,770),fill=(240,240,236));d.rectangle((462,554,562,770),fill=(168,52,40));d.ellipse((536,660,552,676),fill=(236,200,110))
for s,n in((512,'icon-512'),(192,'icon-192'),(180,'apple-touch-icon')): im.resize((s,s),Image.LANCZOS).save(f'{P}/{n}.png')
