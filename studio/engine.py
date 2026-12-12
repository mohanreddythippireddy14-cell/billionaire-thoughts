"""Serial, resumable publishing. Store encrypted state before transferring bytes."""
import base64
from datetime import date, datetime, timedelta
from hashlib import sha256
import json


from statistics import median
from zoneinfo import ZoneInfo

from cryptography.fernet import Fernet

from .lessons import LESSONS, TRIAL
from .youtube import checked

PACIFIC=ZoneInfo('America/Los_Angeles')
INDIA=ZoneInfo('Asia/Kolkata')


class Ledger:
    """Compare-and-swap on the encrypted ledger, independent of the runner disk."""
    def __init__(self,http,env):
        self.http=http
        self.url='https://api.github.com/repos/'+env['GITHUB_REPOSITORY']+'/contents/studio/ledger.enc'
        self.headers={'Authorization':'Bearer '+env['GH_TOKEN']}
        self.box=Fernet(env['TRACE_KEY'].encode())
        r=checked(http.get(self.url,params={'ref':'main'},headers=self.headers),'Read ledger').json()
        self.sha=r['sha']
        blob=base64.b64decode(r['content']).strip()
        self.state=({'schema':1,'records':[]} if blob==b'UNINITIALIZED-v1' else
                    json.loads(self.box.decrypt(blob)))
        if self.state['schema']!=1 or not isinstance(self.state['records'],list):
            raise ValueError('Bad ledger')

    def save(self):
        blob=self.box.encrypt(json.dumps(self.state).encode())
        r=self.http.put(self.url,headers=self.headers,json={
            'content':base64.b64encode(blob).decode(),'branch':'main','sha':self.sha,
            'message':'Record Trace Lab publication state [skip ci]'})
        self.sha=checked(r,'Save ledger. Check write access and conflicting runs').json()['content']['sha']


def winner(records,api,today):
    groups={x.topic:[] for x in LESSONS[:12]}
    for rec in records[:12]:
        when=date.fromisoformat(rec['day'])
        if today-when<timedelta(days=7):
            continue
        result=api.measure(rec['id'],when)
        if result and result[0]>=100 and result[1] is not None:
            groups[rec['topic']].append(float(result[1]))
    if min(map(len,groups.values()))<3:
        return None
    ranked=sorted(((median(values),topic) for topic,values in groups.items()),reverse=True)
    return ranked[0][1] if ranked[0][0]-ranked[1][0]>=5 else None


def choose(records,api,today):
    used={r['key'] for r in records}
    hashes={r['code'] for r in records}
    pool=[l for l in LESSONS if l.key not in used and l.fingerprint not in hashes]
    if not pool:
        return None
    if len(records)<12:
        return pool[0]
    topic=winner(records,api,today)
    if topic and records[-1]['topic']!=topic:
        return next((l for l in pool if l.topic==topic),pool[0])
    return pool[0]


def run(ledger,api,mode,renderer,now=None):
    if mode not in ('private','unlisted','public'):
        raise ValueError('Bad visibility')
    fixed_time=now
    now=now or datetime.now(INDIA)
    slot=now.astimezone(INDIA).date().isoformat()
    today=now.astimezone(PACIFIC).date()
    state=ledger.state
    if state.setdefault('owner',api.channel)!=api.channel:
        raise RuntimeError('Ledger belongs to another channel')
    rows=state['records']
    pending=next((r for r in rows if not r.get('done')),None)
    if pending:
        if pending['mode']!=mode:
            raise RuntimeError('Resolve the previous upload in its original mode first')
        item=next(l for l in [TRIAL,*LESSONS] if l.key==pending['key'])
        if item.fingerprint!=pending['code']:
            raise RuntimeError('Pending lesson changed')
        rec=pending
        data=None
    else:
        if any(r['slot']==slot or r.get('confirmed')==slot for r in rows):
            return 'SKIP • already ran this India date'
        if mode=='private':
            if any(r['key']==TRIAL.key for r in rows):
                return 'SKIP • private trial already complete'
            item=TRIAL
        else:
            if not any(r['key']==TRIAL.key and r['mode']=='private' and r['done'] for r in rows):
                raise RuntimeError('Verify the private trial first')
            pilot=[r for r in rows if r['key']!=TRIAL.key]
            if any(r['mode']!=mode for r in pilot):
                raise RuntimeError('Do not mix visibility cohorts')
            item=choose(pilot,api,today)
            if item is None:
                return 'STOP • all reviewed lessons used'
        data=renderer(item)
        rec={'key':item.key,'topic':item.topic,'code':item.fingerprint,'slot':slot,
             'hash':sha256(data).hexdigest(),'size':len(data),'mode':mode,
             'session':api.start(item,len(data),mode)}
        rows.append(rec)
        ledger.save()  # A conflicting run cannot send bytes without winning this write.
    if 'id' not in rec:
        video_id=api.transfer(rec['session'],rec['size'],data)
        if video_id is None:
            data=renderer(item)
            if sha256(data).hexdigest()!=rec['hash']:
                raise RuntimeError('Resume requires the original identical file')
            video_id=api.transfer(rec['session'],rec['size'],data)
        if not video_id:
            raise RuntimeError('No YouTube video ID returned')
        rec['id']=video_id
        del rec['session']
        ledger.save()
    api.confirm(rec['id'],mode)
    confirmed=fixed_time or datetime.now(INDIA)
    rec.update(done=True,confirmed=confirmed.astimezone(INDIA).date().isoformat(),
               day=confirmed.astimezone(PACIFIC).date().isoformat())
    ledger.save()
    return f'VERIFIED • {mode} • {item.key}'
