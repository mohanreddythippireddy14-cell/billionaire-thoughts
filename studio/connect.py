"""Run only on the owner's computer. No secrets printed or committed."""
import json
import os
from pathlib import Path
import subprocess
import sys

from cryptography.fernet import Fernet
import httpx

from .youtube import YouTube


def main():
    from google_auth_oauthlib.flow import InstalledAppFlow

    if os.environ.get('CI'):
        sys.exit('Use an interactive local terminal.')
    if len(sys.argv)!=3:
        sys.exit('Usage: python -m studio.connect OWNER/REPO UC_CHANNEL_ID')
    repo,channel=sys.argv[1:]
    def gh(*args,secret=None):
        return subprocess.run(['gh',*args,'--repo',repo],input=secret,
                              capture_output=True,text=True,check=True).stdout

    existing=json.loads(gh('secret','list','--json','name'))
    needs_key=not any(x['name']=='TRACE_KEY' for x in existing)
    if needs_key and Path('studio/ledger.enc').read_text().strip()!='UNINITIALIZED-v1':
        sys.exit('Restore the original ledger key. Do not generate a replacement.')
    scopes=['https://www.googleapis.com/auth/'+s for s in
            ('youtube.upload','youtube.readonly','yt-analytics.readonly')]
    flow=InstalledAppFlow.from_client_secrets_file('client_secret.json',scopes)
    token=flow.run_local_server(port=0,prompt='consent',access_type='offline')
    fields=json.dumps({k:getattr(token,k) for k in ('refresh_token','client_id','client_secret')})
    with httpx.Client(timeout=45,trust_env=False) as client:
        YouTube(client,fields,channel)
    if needs_key:
        key=Fernet.generate_key().decode()
        backup=Path.home()/('.trace-lab-'+channel+'.key')
        fd=os.open(backup,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,'w') as f:
            f.write(key)
        print('Keep this recovery key outside the repository:',backup)
        gh('secret','set','TRACE_KEY',secret=key)
    gh('secret','set','TRACE_OAUTH',secret=fields)
    gh('variable','set','TRACE_CHANNEL','--body',channel)
    print('Channel verified. No upload performed. TRACE_MODE is unchanged.')


if __name__=='__main__':
    main()
