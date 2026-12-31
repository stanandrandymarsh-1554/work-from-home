"""Sculpts the first-person hands as blended distance fields and writes src/hands.bin (int16 pos, int8 normal, uint8 colour)."""
import numpy as np,struct,os,json
V=np.array
def cone(P,a,b,ra,rb):
    a,b=V(a,float),V(b,float);d=b-a;t=np.clip(((P-a)@d)/(d@d),0,1);return np.linalg.norm(P-a-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t)
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def ell(P,c,r,ax=None):
    q=P-V(c,float)
    if ax is not None: q=q@ax.T
    r=V(r,float);k=np.linalg.norm(q/r,axis=-1);return (k-1)*r.min()
def unit(v): return v/np.linalg.norm(v)
def polar(deg,r,y): a=np.radians(deg);return V([np.cos(a)*r,y,-np.sin(a)*r])
def sculpt(pose,vox=.0021):
    f=pose['fingers'];th=pose['thumb'];w=V(pose['wrist']);fa=V(pose['arm']);grip=pose['grip']
    pts=np.array([p for x in f for p in x]+list(th)+[w,w+(fa-w)*.45]);lo=pts.min(0)-.024;hi=pts.max(0)+.024;n=np.ceil((hi-lo)/vox).astype(int)
    G=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*vox for i in range(3)],indexing='ij'),-1).astype(np.float32)
    def sdf(P):
        out=None;palm=None
        for i,x in enumerate(f):                                  # metacarpals
            s=w+(V([0,.013-.0095*i,0]));m=cone(P,s,x[0],.0165,.0118);palm=m if palm is None else smin(palm,m,.016)
        palm=smin(palm,cone(P,w,w+(fa-w)*.5,.0235,.027),.022);palm=smin(palm,cone(P,w+V([0,.008,0]),th[0],.018,.0165),.016)       # wrist, thenar
        pal2=ell(P,(w+f[3][0])/2+V([0,-.006,.0]),(.018,.018,.03));palm=smin(palm,pal2,.014)
        d=palm
        for i,x in enumerate(f):
            k=[1,1.03,.97,.85][i];r=[.0102*k,.0092*k,.0083*k,.0074*k]
            g=cone(P,x[0],x[1],r[0]*1.04,r[1]);g=smin(g,cone(P,x[1],x[2],r[1],r[2]),.003);g=smin(g,cone(P,x[2],x[3],r[2],r[3]),.003)
            for j,q in((1,r[1]*1.05),(2,r[2]*1.04)): g=smin(g,np.linalg.norm(P-x[j],axis=-1)-q,.004)          # joints
            out2=unit(V([x[0][0],0,x[0][2]]));kn=np.linalg.norm(P-(x[0]+out2*.0035),axis=-1)-.0098*k;g=smin(g,kn,.007)
            d=smin(d,g,.0052)
        t=cone(P,th[0],th[1],.0158,.0114);t=smin(t,cone(P,th[1],th[2],.0114,.0106),.005);t=smin(t,np.linalg.norm(P-th[1],axis=-1)-.0119,.005);t=smin(t,np.linalg.norm(P-th[2],axis=-1)-.0110,.004)
        ax=unit(th[3]-th[2]);o=unit(pose['tnail']-ax*(pose['tnail']@ax));sd=np.cross(ax,o);M=np.stack([ax,o,sd]);pad=ell(P,th[2]+(th[3]-th[2])*.62,(.0165,.0086,.0101),M);t=smin(t,pad,.006)
        d=smin(d,t,.009)
        # nails: shallow groove round a raised plate
        d2=ell(P,th[2]+(th[3]-th[2])*.86+o*.0062,(.0088,.0036,.0076),M);nail=[d2]
        for i,x in enumerate(f):
            a=unit(x[3]-x[2]);u=unit(V([x[3][0],0,x[3][2]]));u=unit(u-a*(u@a));M2=np.stack([a,u,np.cross(a,u)]);k=[1,1.03,.97,.85][i];nail.append(ell(P,x[3]+a*.002+u*.0050*k,(.0066*k,.0030*k,.0054*k),M2))
        nl=np.minimum.reduce(nail);d=np.minimum(d+.0007*np.exp(-(nl/.0009)**2),nl)
        # creases over the joints
        for q,ax2,s in pose['cr'](f,th): u=(P-q)@ax2;near=np.exp(-(np.linalg.norm(P-q,axis=-1)/.012)**4);d=d+near*s*(np.exp(-(u/.0009)**2)+.7*np.exp(-((u-.0028)/.0008)**2)+.7*np.exp(-((u+.0028)/.0008)**2))
        cyl=np.hypot(P[...,0],P[...,2])-grip;return np.maximum(d,-cyl),nl
    F=np.empty(G.shape[:3],np.float32)
    for i in range(0,n[0],24): F[i:i+24]=sdf(G[i:i+24].astype(float))[0]
    # surface nets
    s=F<0;c=np.zeros(np.array(F.shape)-1,int)
    for i in range(8): o=(i&1,i>>1&1,i>>2&1);c+=s[o[0]:F.shape[0]-1+o[0],o[1]:F.shape[1]-1+o[1],o[2]:F.shape[2]-1+o[2]]
    act=(c>0)&(c<8);idx=-np.ones(act.shape,int);cells=np.argwhere(act);idx[act]=np.arange(len(cells));acc=np.zeros((len(cells),3));cnt=np.zeros(len(cells))
    for ax in range(3):
        e=np.eye(3,dtype=int)[ax];oth=[k for k in range(3) if k!=ax]
        for a in(0,1):
            for b in(0,1):
                o=np.zeros(3,int);o[oth[0]]=a;o[oth[1]]=b;p=cells+o;q=p+e;f0=F[tuple(p.T)];f1=F[tuple(q.T)];m=(f0<0)!=(f1<0);t=np.where(m,f0/np.where(m,f0-f1,1),0);acc+=np.where(m[:,None],p+t[:,None]*e,0);cnt+=m
    vtx=lo+acc/cnt[:,None]*vox;tri=[]
    for ax in range(3):
        u,v=(ax+1)%3,(ax+2)%3;e=np.eye(3,dtype=int);E=np.argwhere((s!=np.roll(s,-1,ax)))
        E=E[(E[:,ax]<F.shape[ax]-1)&(E[:,u]>0)&(E[:,v]>0)&(E[:,u]<F.shape[u]-1)&(E[:,v]<F.shape[v]-1)];ins=s[tuple(E.T)]
        q=[idx[tuple((E-a*e[u]-b*e[v]).T)] for a,b in((0,0),(1,0),(1,1),(0,1))]
        A=np.stack([q[0],q[1],q[2],q[0],q[2],q[3]],1);B=A[:,[0,2,1,3,5,4]];tri.append(np.where(ins[:,None],A,B))
    tri=np.concatenate(tri).reshape(-1,3);h=.0006
    for _ in range(2): d0=sdf(vtx)[0];gr=np.stack([(sdf(vtx+h*e)[0]-sdf(vtx-h*e)[0]) for e in np.eye(3)],-1);gr/=np.linalg.norm(gr,axis=-1,keepdims=True)+1e-9;vtx=vtx-gr*d0[:,None]*.7
    # colour: base, redder joints and tips, pale nails, darker creases between fingers
    base=V([226,176,146.]);C=np.ones((len(vtx),3))*base;tips=np.min([np.linalg.norm(vtx-x[3],axis=-1) for x in f]+[np.linalg.norm(vtx-th[3],axis=-1)],0);jt=np.min([np.linalg.norm(vtx-x[j],axis=-1) for x in f for j in(0,1,2)]+[np.linalg.norm(vtx-th[j],axis=-1) for j in(1,2)],0)
    r=np.clip(np.exp(-(tips/.014)**2)*.75+np.exp(-(jt/.011)**2)*.55,0,1)[:,None];C=C*(1-r)+V([216,146,122.])*r
    ao=np.clip(np.mean([sdf(vtx+gr*z)[0]/z for z in(.004,.009,.016)],0),0,1)[:,None];C=C*(.50+.50*ao)*V([1,1,1])+V([26,4,0])*(1-ao)
    nl=sdf(vtx)[1];m=np.clip(1-nl/.0004,0,1)[:,None];C=C*(1-m)+V([238,196,178.])*m
    ph=sum(np.sin(vtx@(np.random.default_rng(k).standard_normal(3)*V([1,1,1])*(180+90*k))+k) for k in range(6))/6;C*=1+.035*ph[:,None]
    # orientation check
    fn=np.cross(vtx[tri[:,1]]-vtx[tri[:,0]],vtx[tri[:,2]]-vtx[tri[:,0]]);flip=(fn*gr[tri[:,0]]).sum(1)<0;tri[flip]=tri[flip][:,[0,2,1]]
    return vtx,gr,np.clip(C,0,255),tri
def cr(f,th):
    o=[]
    for x in f: o+=[(x[1],unit(x[2]-x[0]),.00035),(x[2],unit(x[3]-x[1]),.00028)]
    return o+[(th[2],unit(th[3]-th[1]),.00042),(th[1],unit(th[2]-th[0]),.0003)]
def fingers(mcp,ang,rad,dy): return [[V(m,float)]+[polar(a+ang[4][i],r*[1,1.01,1,.985][i],m[1]+dy*(j+1)) for j,(a,r) in enumerate(zip(ang[:3],rad))] for i,m in enumerate(mcp)]
mug=dict(grip=.0408,wrist=[.092,-.026,.062],arm=[.150,-.085,.22],tnail=V([.25,.35,1.]),cr=cr,
  fingers=fingers([[.0655,.026,-.017],[.0690,.007,-.021],[.0670,-.012,-.017],[.0610,-.030,-.009]],[64,101,130,None,[0,3,0,-7]],[.0605,.0535,.0492],-.0012),
  thumb=[V([.069,-.006,.047]),V([.0455,.004,.0475]),V([.0170,.0165,.0530]),V([-.0065,.0255,.0505])])
axe=dict(grip=.0142,wrist=[.066,-.030,.060],arm=[.115,-.10,.21],tnail=V([.1,.5,1.]),cr=cr,
  fingers=fingers([[.0500,.026,-.010],[.0530,.006,-.014],[.0510,-.013,-.010],[.0460,-.031,-.003]],[62,118,188,None,[0,3,0,-6]],[.0440,.0285,.0238],-.001),
  thumb=[V([.046,.000,.042]),V([.0270,.014,.0350]),V([.0020,.0240,.0270]),V([-.0190,.0235,.0150])])
out=bytearray();meta=[]
for name,p in(('mug',mug),('axe',axe)):
    v,n,c,t=sculpt(p);assert len(v)<65536,len(v);print(name,len(v),len(t))
    meta.append((len(v),len(t)));blob=np.round(v*1e5).astype('<i2').tobytes()+np.round(n*127).astype('i1').tobytes()+c.astype('u1').tobytes()
    blob+=b'\0'*(-len(blob)%4)+t.astype('<u2').tobytes();blob+=b'\0'*(-len(blob)%4);out+=struct.pack('<II',len(v),len(t))+blob
open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/hands.bin'),'wb').write(out);print(len(out)//1024,'KB')
