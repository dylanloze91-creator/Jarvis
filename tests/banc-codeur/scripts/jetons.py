import json,glob,os
B='C:/dev/jarvis-data/apprenti/carte-12/traces/'
for n in ('p1','p2','p3','p4','j1','j2','j3','j4'):
    for f in ('etapes','libre'):
        for p in sorted(glob.glob(f'{B}{f}/{n}-*/*/essai-1/reponses.jsonl')):
            L=[json.loads(l) for l in open(p,encoding='utf8')]; j=sum(r['reponse'].get('jetons') or len(r['reponse'].get('reflexion') or '')//4 for r in L)
            print(n,f,p.split('/')[-3][:13],len(L),'réponses',j,'jetons, soit',round(j/70/60,1),'min au calme')
