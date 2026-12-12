import argparse
import json
import os
from pathlib import Path
import sys

import httpx

from .engine import Ledger, run
from .film import render
from .lessons import LESSONS, TRIAL
from .youtube import YouTube


def export(item):
    n=0 if item==TRIAL else LESSONS.index(item)+1
    out=Path('out')/f'TraceLab-{n:02}.mp4'
    digest=render(item,n,out)
    meta={'title':item.title,'description':item.description,'lesson':item.key,'sha256':digest}
    out.with_suffix('.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
    print(f'RENDERED • {out} • {digest[:12]}',flush=True)
    return out.read_bytes()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('command',choices=['preview','live'])
    parser.add_argument('--episode',type=int,choices=range(len(LESSONS)+1),default=1)
    args=parser.parse_args()
    if args.command=='preview':
        export(([TRIAL]+LESSONS)[args.episode])
        print('PREVIEW ONLY • no network requests')
        return
    env=os.environ
    if env.get('GITHUB_REF')!='refs/heads/main' or env.get('GITHUB_ACTIONS')!='true':
        raise RuntimeError('Live mode is restricted to GitHub Actions on main')
    mode=env['TRACE_MODE']
    gate={'workflow_dispatch':{'private'},'schedule':{'unlisted','public'}}
    if mode not in gate.get(env.get('GITHUB_EVENT_NAME'),set()):
        raise RuntimeError('Unexpected trigger or visibility')
    with httpx.Client(timeout=90,follow_redirects=False,trust_env=False) as client:
        api=YouTube(client,env['TRACE_OAUTH'],env['TRACE_CHANNEL'])
        ledger=Ledger(client,env)
        result=run(ledger,api,mode,export)
        print(result)
        if result.startswith('STOP'):
            print('::warning::Queue finished. Disable TRACE_MODE and review the pilot.')


if __name__=='__main__':
    try:
        main()
    except httpx.TransportError as exc:
        sys.exit('Network failure: '+type(exc).__name__+'; inspect the saved attempt before retrying.')
