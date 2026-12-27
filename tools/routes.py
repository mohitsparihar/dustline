# Picks stretches of real roads from OpenStreetMap extracts (tools/raw/*.json).
import json, math, sys
R=111320
def load(n): return {w['id']:w for w in json.load(open(f'tools/raw/{n}.json'))['elements']}
def pts(w): return [(p['lat'],p['lon']) for p in w['geometry']]
def xy(P):
    a,b=P[len(P)//2]; c=math.cos(math.radians(a)); return [((q-b)*R*c,(p-a)*R) for p,q in P]
def resample(X,ds):
    out=[X[0]]; need=ds
    for a,b in zip(X,X[1:]):
        L=math.hypot(b[0]-a[0],b[1]-a[1]); d=need
        while d<=L: out.append((a[0]+(b[0]-a[0])*d/L,a[1]+(b[1]-a[1])*d/L)); d+=ds
        need=d-L
    return out
def stats(Q,ds=10):
    h=[math.atan2(b[0]-a[0],b[1]-a[1]) for a,b in zip(Q,Q[1:])]
    t=[math.degrees((b-a+math.pi)%(2*math.pi)-math.pi) for a,b in zip(h,h[1:])]
    m=1e9
    for i in range(0,len(Q),2):
        for j in range(i+12,len(Q),2): m=min(m,math.hypot(Q[i][0]-Q[j][0],Q[i][1]-Q[j][1]))
    return sum(map(abs,t)),m
if __name__=='__main__':
    for n,ids,L in [('munnar',[798451990,797908351],3000),('khardung',[388040546,31262166],3000),('zuluk',[243754227],3000),('sam',None,3400)]:
        W=load(n); res=[]
        for i in ids or W:
            P=pts(W[i]); X=xy(P); Q=resample(X,10); k=L//10
            c=math.cos(math.radians(P[len(P)//2][0])); la,lo=P[len(P)//2]
            for s in range(0,len(Q)-k,25):
                q=Q[s:s+k]; t,m=stats(q); res.append((t if m>(22 if n=='zuluk' else 26) else 0,round(m),i,s*10,(round(la+q[0][1]/R,4),round(lo+q[0][0]/R/c,4))))
        res.sort(reverse=True); print(n); [print('  turn',round(r[0]),'gap',*r[1:]) for r in res[:7]]
    W=load('noida')
    for w in W.values(): print(w['id'],w['tags'],len(w['geometry']),pts(w)[0],pts(w)[-1])
