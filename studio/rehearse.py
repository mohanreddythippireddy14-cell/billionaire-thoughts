"""End-to-end dry run against local HTTP fixtures with real encoded bytes."""
from datetime import timedelta
from pathlib import Path
import json
from .lessons import LESSONS, TRIAL
from .film import verify
from .test_studio import FakeServices, NOW
from .engine import run


def main():
    service=FakeServices()
    service.interrupt=True
    cards=[]
    def read(item):
        number=[TRIAL,*LESSONS].index(item)
        path=Path('out')/f'TraceLab-{number:02}.mp4'
        digest=verify(path)
        meta={'lesson':item.key,'title':item.title,'description':item.description,'sha256':digest}
        path.with_suffix('.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
        cards.append({'episode':number,'topic':item.topic,'sha256':digest})
        return path.read_bytes()

    with service.client:
        for n in range(len(LESSONS)+1):
            mode='private' if not n else 'public'
            when=NOW+timedelta(days=2*n)
            print('SIMULATION',run(service.ledger(),service.api(),mode,read,when),flush=True)
            if not run(service.ledger(),service.api(),mode,read,when).startswith('SKIP'):
                raise RuntimeError('Repeat protection failed')
        stop=run(service.ledger(),service.api(),'public',read,when+timedelta(days=7))
        if not stop.startswith('STOP') or service.chunks!=len(LESSONS)+1:
            raise RuntimeError('Queue did not stop cleanly')
    if len({x['sha256'] for x in cards})!=len(cards):
        raise ValueError('Duplicate video')
    print('SIMULATION',stop)
    Path('out/rehearsal.json').write_text(json.dumps({
        'network':'mock only','real_uploads':0,'simulated_transfers':service.chunks,
        'duplicate_runs_skipped':len(cards),'queue':stop,'films':cards},indent=2)+'\n')


if __name__=='__main__':
    main()
