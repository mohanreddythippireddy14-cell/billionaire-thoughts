"""Small, injectable YouTube adapter. No secrets or session URLs in logs."""
import base64
import json
import re
import time
from datetime import timedelta
from urllib.parse import urlparse

import httpx

API='https://www.googleapis.com/youtube/v3/'
UPLOAD='https://www.googleapis.com/upload/youtube/v3/videos'
ANALYTICS='https://youtubeanalytics.googleapis.com/v2/reports'
OAUTH='https://oauth2.googleapis.com/token'


def credentials(value):
    try:
        value=value.strip()
        raw=json.loads(value if value.startswith('{') else base64.b64decode(''.join(value.split()),validate=True))
        return {k:raw[k] for k in ('client_id','client_secret','refresh_token')
                if isinstance(raw[k],str) and raw[k]}
    except (ValueError,KeyError,TypeError):
        raise ValueError('Use OAuth user JSON or its Base64 encoding') from None


def checked(response,action):
    if response.status_code not in (200,201):
        raise RuntimeError(f'{action} returned HTTP {response.status_code}')
    return response


def session_url(url):
    parts=urlparse(url)
    if (parts.scheme!='https' or parts.netloc not in ('www.googleapis.com','youtube.googleapis.com')
            or not parts.path.startswith('/upload/youtube/')):
        raise ValueError('Unexpected upload destination')
    return url


class YouTube:
    def __init__(self,client,secret,channel):
        fields=credentials(secret)
        if len(fields)!=3 or not re.fullmatch('UC[A-Za-z0-9_-]{22}',channel):
            raise ValueError('Check refresh credentials and target channel ID')
        self.http=client
        self.channel=channel
        r=client.post(OAUTH,data={**fields,'grant_type':'refresh_token'})
        token=checked(r,'Google OAuth refresh').json()['access_token']
        self.auth={'Authorization':'Bearer '+token}
        channels=self.get(API+'channels',part='id',mine='true')['items']
        if [x['id'] for x in channels]!=[channel]:
            raise RuntimeError('Channel mismatch. Upload blocked.')

    def get(self,url,**params):
        for delay in (1,2,4,None):
            try:
                r=self.http.get(url,headers=self.auth,params=params)
            except httpx.TransportError:
                if delay is None:
                    raise
            else:
                if r.status_code not in (429,500,502,503,504) or delay is None:
                    return checked(r,'Read YouTube data').json()
            time.sleep(delay)

    def start(self,lesson,size,privacy):
        if privacy not in ('public','private','unlisted'):
            raise ValueError('Choose a visibility')
        body={'snippet':{'title':lesson.title,'description':lesson.description,
                         'categoryId':'27','defaultLanguage':'en'},
              'status':{'privacyStatus':privacy,'selfDeclaredMadeForKids':False}}
        r=self.http.post(UPLOAD,params={'uploadType':'resumable','part':'snippet,status',
                          'notifySubscribers':'false'},json=body,
                          headers={**self.auth,'X-Upload-Content-Length':str(size),
                                   'X-Upload-Content-Type':'video/mp4'})
        return session_url(checked(r,'Start upload').headers['location'])

    def transfer(self,url,total,data=None):
        # On restart, query the exact existing session. Never create a second insert.
        session_url(url)
        start=0
        if data is not None and len(data)!=total:
            raise ValueError('File length changed')
        probe=data is None
        for attempt in range(7):
            span=f'bytes */{total}' if probe else f'bytes {start}-{total-1}/{total}'
            try:
                r=self.http.put(url,content=b'' if probe else data[start:],
                                headers={**self.auth,'Content-Type':'video/mp4','Content-Range':span})
            except httpx.TransportError:
                probe=True
            else:
                if r.status_code in (200,201):
                    return r.json()['id']
                if r.status_code==308:
                    match=re.fullmatch(r'bytes=0-(\d+)',r.headers.get('range',''))
                    if 'range' in r.headers and not match:
                        raise RuntimeError('Invalid resume response')
                    start=int(match[1])+1 if match else 0
                    if data is None:
                        return None
                    probe=start>=total
                elif r.status_code in (429,500,502,503,504):
                    probe=True
                else:
                    checked(r,'Upload session. Reconcile with Studio before retrying')
            time.sleep(min(2**attempt,16))
        raise RuntimeError('Upload unresolved. The saved session will be checked on the next run.')

    def confirm(self,video_id,privacy):
        for _ in range(24):
            rows=self.get(API+'videos',part='snippet,status',id=video_id).get('items',[])
            if rows:
                row=rows[0]
                if row['id']!=video_id or row['snippet']['channelId']!=self.channel:
                    raise RuntimeError('Unexpected video or owner')
                status=row['status']
                if status['uploadStatus']=='processed':
                    if status['privacyStatus']!=privacy:
                        raise RuntimeError('Actual visibility differs. Check YouTube Studio.')
                    return
                if status['uploadStatus'] in ('failed','rejected','deleted'):
                    raise RuntimeError('YouTube did not process the upload')
            time.sleep(10)
        raise RuntimeError('Processing pending. Next run checks the existing ID.')

    def measure(self,video_id,day):
        # Exactly the first three complete Pacific reporting days after publication.
        result=self.get(ANALYTICS,ids='channel==MINE',filters='video=='+video_id,
                        startDate=(day+timedelta(days=1)).isoformat(),
                        endDate=(day+timedelta(days=3)).isoformat(),
                        metrics='engagedViews,averageViewPercentage')
        return result['rows'][0] if result.get('rows') else None
