"""Bakes the first-person hands: takes the right arm of the MakeHuman base body (CC0, via the npm package ara3d-data),
closes its own finger bones round a mug and an axe handle, and simplifies them into a plain, slightly chunky shape and writes src/hands.bin.
Usage: make_hands.py <ara3d-data/assets folder>. Needs numpy, scipy."""
import sys,gzip,struct,json,os,numpy as np
from scipy.optimize import minimize
from scipy.spatial.transform import Rotation as Ro
SRC=sys.argv[1];OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src');V=np.array
b=gzip.decompress(open(SRC+'/base.pack','rb').read());n=struct.unpack('<I',b[4:8])[0];H=json.loads(b[8:8+n])
A={a['name']:np.frombuffer(b,{'Uint32Array':'<u4','Uint8Array':'u1','Float32Array':'<f4'}[a['type']],a['length'],8+n+a['offset']) for a in H['arrays']}
P=A['positions'].reshape(-1,3).astype(float)/10;F=A['faceVerts'].reshape(-1,4).astype(int);T=A['faceUVs'].reshape(-1,4).astype(int);UV=A['uvs'].reshape(-1,2).astype(float)
names=[x['name'] for x in H['meta']['bones']];J={k:P[v].mean(0) for k,v in H['meta']['joints'].items()}
hd=lambda k:J[k+'.R____head'];tl=lambda k:J[k+'.R____tail']
Wt=np.zeros((len(P),len(names)))
for i in range(len(P)):
    s=slice(A['wOff'][i],A['wOff'][i+1]);Wt[i,A['wBone'][s]]=A['wVal'][s]
ARM=[k for k in names if k.endswith('.R') and k.startswith(('wrist','metacarpal','finger','lowerarm'))];ids=[names.index(k) for k in ARM]
keep=(Wt[:,ids].sum(1)>.5*Wt.sum(1))[F].all(1)&(A['regions'][F]<20).all(1)&((P[F].mean(1)-J['wrist.R____head'])@(J['lowerarm02.R____head']-J['wrist.R____head'])/np.linalg.norm(J['lowerarm02.R____head']-J['wrist.R____head'])<.066);F=F[keep];T=T[keep]
# frame: x along the fingers, y toward the thumb side, z out of the palm
o=hd('wrist');fw=hd('finger3-1')-o;fw/=np.linalg.norm(fw);up=hd('finger2-1')-hd('finger5-1');up-=fw*(up@fw);up/=np.linalg.norm(up);pn=np.cross(fw,up)
if (tl('finger3-3')-hd('finger3-1'))@pn<0: pn=-pn
M=np.stack([fw,up,pn]);loc=lambda p:(p-o)@M.T
if np.linalg.det(M)<0: print('mirrored frame')
used=np.unique(F);re=-np.ones(len(P),int);re[used]=np.arange(len(used));X=loc(P[used]);W=Wt[used][:,ids];W/=W.sum(1,keepdims=True);F=re[F]
hj={k:loc(J[k+'____head']) for k in ARM};tj={k:loc(J[k+'____tail']) for k in ARM};bi={k:i for i,k in enumerate(ARM)}
par={'finger1-1.R':None}
for f in range(1,6):
    for j in(2,3): par[f'finger{f}-{j}.R']=f'finger{f}-{j-1}.R'
def axis(f):
    a,bn=hj[f'finger{f}-1.R'],tj[f'finger{f}-3.R'];d=bn-a;d/=np.linalg.norm(d)
    s=V([0,0,1.]) if f>1 else (V([.06,-.02,.02])-hj['finger1-2.R'])
    x=np.cross(d,s);return x/np.linalg.norm(x),d
AX={f:axis(f) for f in range(1,6)}
def pose(ang,arm): # ang[f]=(flex1,flex2,flex3,spread,twist)
    R={k:np.eye(4) for k in ARM}
    def rot(r,c): m=np.eye(4);m[:3,:3]=r.as_matrix();m[:3,3]=c-m[:3,:3]@c;return m
    for f in range(1,6):
        ax,d=AX[f];g=np.eye(4)
        for j in(1,2,3):
            k=f'finger{f}-{j}.R';r=Ro.from_rotvec(ax*ang[f][j-1])
            if j==1: r=Ro.from_rotvec(np.cross(d,ax)*ang[f][3])*Ro.from_rotvec(d*ang[f][4])*r if f==1 else Ro.from_rotvec(V([0,0,1.])*ang[f][3])*r
            g=g@rot(r,hj[k]);R[k]=g
    for k in('lowerarm01.R','lowerarm02.R'): R[k]=rot(arm,np.zeros(3))
    return R
def skin(R,X=X,W=W): m=np.einsum('vb,bij->vij',W,np.stack([R[k] for k in ARM]));return np.einsum('vij,vj->vi',m[:,:3,:3],X)+m[:,:3,3]
def close(r,tilt,along,off,arm,lim,thumb0,zt,near,ip): # cylinder of radius r across the palm; returns angles
    ca=V([np.sin(tilt),np.cos(tilt),0]) # its axis in the hand's frame
    ang={f:[0,0,0,0,0] for f in range(1,6)};sp={2:.05,3:0,4:-.04,5:-.10}
    palm=W[:,[bi[k] for k in ARM if k.startswith(('metacarpal','wrist'))]].sum(1)>.8
    c=V([along,0,0]);dist=lambda Y,c:np.linalg.norm((Y-c)-np.outer((Y-c)@ca,ca),axis=1)
    lo,hi=0,.2                                             # lift the cylinder off the palm until it just rests on it
    for _ in range(30):
        m=(lo+hi)/2
        if dist(X[palm],c+V([0,0,m])).min()<r+off: lo=m
        else: hi=m
    c=c+V([0,0,hi])
    for f in(2,3,4,5):
        segs=[W[:,bi[f'finger{f}-{j}.R']]>.6 for j in(1,2,3)];rest=V(lim)*(1+.05*(f-3))
        def fc(a,f=f,segs=segs,rest=rest): # every phalanx rests on the cylinder, bending in natural proportion
            q=dict(ang);q[f]=[*a,sp[f],0];R=pose(q,arm);e=0
            for g,w in zip(segs,(.5,1,1)): d=dist(skin(R,X[g],W[g]),c)-r;e+=w*min(d.min()*1e3,8)**2+(np.minimum(d,0)**2).sum()*2e5
            return e+6*((a-rest)**2).sum()+300*(np.maximum(-a,0)**2+np.maximum(a-V([1.6,1.9,1.25]),0)**2).sum()+8*(a[2]-.6*a[1])**2
        z=min((minimize(fc,rest*k,method='Powell',options=dict(xtol=1e-3)) for k in(.6,1)),key=lambda z:z.fun);ang[f]=[*z.x,sp[f],0]
    # thumb: pad on the cylinder, on the near side, bending no further than a thumb does
    s3=W[:,bi['finger1-3.R']]>.6;s2=W[:,bi['finger1-2.R']]>.6;sm=W[:,bi['finger1-1.R']]>.6
    lb=V([-.8,.12,.15,-1.1,-1.1]);ub=V([1.1,.7,ip,1.1,1.1]);want=V(near)/np.linalg.norm(near)
    def cost(a):
        q=dict(ang);q[1]=list(a);R=pose(q,arm);d3=dist(skin(R,X[s3],W[s3]),c)-r-.001;d2=dist(skin(R,X[s2],W[s2]),c)-r;d1=dist(skin(R,X[sm],W[sm]),c)-r
        tip=(R['finger1-3.R']@np.append(tj['finger1-3.R'],1))[:3];h=(tip-c)@ca
        e=(d3.min()*1e3)**2+.4*(d2.min()*1e3)**2+sum((np.minimum(d,0)**2).sum() for d in(d3,d2,d1))*2e5+((h-zt)*150)**2
        q=tip-c-ca*h;e+=60*max(0,.97-q[[0,2]]@want/np.linalg.norm(q))+0 # round the side the fingers do not cover
        return e+1.2*((a-V(thumb0))**2).sum()+300*(np.maximum(a-ub,0)**2+np.maximum(lb-a,0)**2).sum()
    best=min((minimize(cost,V(thumb0)+V(k),method='Powell',options=dict(maxiter=4000,xtol=1e-3)) for k in([0]*5,[.6,0,0,.6,0],[.6,0,0,-.6,0],[0,0,0,.8,.6],[0,0,0,-.8,-.6],[.7,.1,.1,0,.8],[.7,.1,.1,0,-.8])),key=lambda z:z.fun);ang[1]=list(best.x)
    print('fingers',{f:np.degrees(ang[f][:3]).round().tolist() for f in ang},'thumb',np.degrees(best.x).round().tolist(),'cost',round(best.fun,2));return ang,c,ca
def subdivide(X,F,U,T): # Catmull-Clark, uv linear
    nv=len(X);fc=X[F].mean(1);E=np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),1);ue,ei=np.unique(E,axis=0,return_inverse=True);ei=ei.reshape(-1);cnt=np.bincount(ei);fi=np.repeat(np.arange(len(F)),4)
    fs=np.zeros((len(ue),3));np.add.at(fs,ei,fc[fi]);mid=X[ue].mean(1);ep=np.where((cnt==2)[:,None],(mid*2+fs)/4,mid)
    val=np.bincount(F.reshape(-1),minlength=nv);Q=np.zeros((nv,3));np.add.at(Q,F.reshape(-1),fc[fi]);Q/=np.maximum(val,1)[:,None]
    ne=np.bincount(ue.reshape(-1),minlength=nv);Rm=np.zeros((nv,3));np.add.at(Rm,ue.reshape(-1),np.repeat(mid,2,0));Rm/=np.maximum(ne,1)[:,None]
    N=np.maximum(val,1)[:,None];Y=(Q+2*Rm+(N-3)*X)/N;be=ue[cnt==1];bd=np.zeros(nv,bool);bd[be.reshape(-1)]=True;Y[bd]=X[bd]
    e=ei.reshape(-1,4);V0=nv;V1=nv+len(ue);nf=np.arange(len(F))+V1;NF=np.concatenate([np.stack([F[:,i],e[:,i]+V0,nf,e[:,i-1]+V0],1) for i in range(4)])
    u=U[T];m=(u+np.roll(u,-1,1))/2;c=u.mean(1);NU=np.concatenate([np.stack([u[:,i],m[:,i],c,m[:,i-1]],1) for i in range(4)]);return np.concatenate([Y,ep,fc]),NF,NU.reshape(-1,2),np.arange(len(NF)*4).reshape(-1,4)
def simplify(X,F,W): # stylise: melt nails, tendons and creases, then plump the fingers back up
    E=np.unique(np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),1),axis=0);n=np.bincount(E.reshape(-1),minlength=len(X));Y=X.copy()
    ends=np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),1);u,c=np.unique(ends,axis=0,return_counts=True);rim=np.zeros(len(X),bool);rim[u[c==1].reshape(-1)]=True
    def lap(Y): m=np.zeros_like(Y);np.add.at(m,E[:,0],Y[E[:,1]]);np.add.at(m,E[:,1],Y[E[:,0]]);d=m/np.maximum(n,1)[:,None]-Y;d[rim]=0;return d
    for _ in range(SMOOTH): Y=Y+.5*lap(Y);Y=Y-.51*lap(Y)
    for _ in range(3): Y=Y+.5*lap(Y)
    N=np.zeros_like(Y);fn=np.cross(Y[F[:,2]]-Y[F[:,0]],Y[F[:,3]]-Y[F[:,1]]);np.add.at(N,F.reshape(-1),np.repeat(fn,4,0));N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    if ((X-X.mean(0))*N).sum()<0: N=-N
    fing=W[:,[bi[k] for k in ARM if k.startswith('finger')]].sum(1);return Y+N*(PLUMP*fing+.0008)[:,None]
SMOOTH,PLUMP=14,.0030
def coat(): # rubber-dipped work glove: fingers and palm are coated, the back and the cuff are knitted
    fn=np.cross(X[F[:,2]]-X[F[:,0]],X[F[:,3]]-X[F[:,1]]);N=np.zeros_like(X);np.add.at(N,F.reshape(-1),np.repeat(fn,4,0));N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    pal=W[:,[bi[k] for k in ARM if k.startswith('metacarpal')]].sum(1)>.5
    if N[pal&(X[:,2]>np.median(X[pal,2]))][:,2].mean()<0: N=-N
    tip=W[:,[bi[k] for k in ARM if k.endswith(('-2.R','-3.R')) ]].sum(1);side=np.clip(.5+N[:,2]*1.2,0,1)*np.clip((X[:,0]-.004)/.012,0,1)
    return np.c_[np.maximum(tip,side),X[:,:2]*0]
COAT=coat()
def bake(G,arm,G2):
    r,tilt,along,off,lim,th,zt,near,ip=G;ang,c,ca=close(r,tilt,along,off,arm,lim,th,zt,near,ip);Y=skin(pose(ang,arm));Y,f,u,t=subdivide(simplify(Y,F,W),F,UV*0,T);Y,f,u,t=subdivide(Y,f,u,t);C,g,u2,t2=subdivide(COAT,F,UV*0,T);C=subdivide(C,g,u2,t2)[0][:,0]
    # into the grip's frame: y along the cylinder, x from its axis to the palm
    ey=ca;ex=V([0,0,-1.]);ex=ex-ey*(ex@ey);ex/=np.linalg.norm(ex);ez=-np.cross(ex,ey);yw=G2;ex,ez=ex*np.cos(yw)+ez*np.sin(yw),ez*np.cos(yw)-ex*np.sin(yw);B=np.stack([ex,ey,ez]);Y=(Y-c)@B.T
    wr=(np.zeros(3)-c)@B.T;el=(arm.apply(hj['lowerarm02.R'])-c)@B.T;print('wrist',wr.round(4).tolist(),'forearm',el.round(4).tolist(),'det',round(np.linalg.det(B)*np.linalg.det(M)))
    nr=np.zeros_like(Y);a,bb,cc,d=(Y[f[:,i]] for i in range(4));fn=np.cross(cc-a,d-bb);np.add.at(nr,f.reshape(-1),np.repeat(fn,4,0));nr/=np.linalg.norm(nr,axis=1,keepdims=True)+1e-12
    key=np.round(np.c_[f.reshape(-1),u[t.reshape(-1)]*8192]).astype(int);k,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1,4);vi=f.reshape(-1)[first];uu=u[t.reshape(-1)][first]
    if np.linalg.det(B)*np.linalg.det(M)<0: inv=inv[:,::-1];nr=-nr
    tri=np.concatenate([inv[:,[0,1,2]],inv[:,[0,2,3]]]);print('verts',len(vi),'tris',len(tri))
    o=struct.pack('<II',len(vi),len(tri))+np.round(Y[vi]*1e5).astype('<i2').tobytes()+np.round(nr[vi]*127).astype('i1').tobytes()+np.round(np.clip((C[vi]-.4)/.2,0,1)*255).astype('u1').tobytes()
    o+=b'\0'*(-len(o)%4)+tri.astype('<u2').tobytes();return o+b'\0'*(-len(o)%4)
bend=lambda ext,dev:Ro.from_euler('yz',[ext,dev])
out=bake((.0405,.10,.084,.0005,(.75,.75,.45),(.15,.25,.35,.2,0),.022,(-.95,.3),.45),bend(-.3,.3),.55)
out+=bake((.0135,.22,.078,.0005,(1.2,1.5,.9),(.3,.4,.5,.1,0),.024,(-.7,.7),.9),bend(-.2,.3),.5)
open(OUT+'/hands.bin','wb').write(out);print(len(out),'bytes')
