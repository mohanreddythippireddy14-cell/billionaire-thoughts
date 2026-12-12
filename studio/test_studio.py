"""Offline integration tests. No live credentials or endpoints."""
import base64
from datetime import datetime, timedelta
import json
import unittest
from unittest.mock import Mock, patch

from cryptography.fernet import Fernet, InvalidToken
import httpx

from .engine import Ledger, run, winner, INDIA
from .film import frame
from .lessons import LESSONS, TRIAL
from .youtube import ANALYTICS, API, OAUTH, UPLOAD, YouTube, credentials

CHANNEL='UC'+'a'*22
SECRET=json.dumps(dict(client_id='example',client_secret='example',refresh_token='dummy'))
NOW=datetime(2026,12,14,19,13,tzinfo=INDIA)
URI=UPLOAD+'?upload_id=example'


class FakeServices:
    """Stateful HTTP fixtures, including lost-response and storage-conflict cases."""
    def __init__(self):
        self.version=0
        self.blob=base64.b64encode(b'UNINITIALIZED-v1').decode()
        self.count=0
        self.chunks=0
        self.current=None
        self.forced=None
        self.conflict=False
        self.interrupt=False
        self.uri=URI
        self.client=httpx.Client(transport=httpx.MockTransport(self.route))
        self.env={'GITHUB_REPOSITORY':'fake/project','GH_TOKEN':'fake','TRACE_KEY':Fernet.generate_key().decode()}

    def route(self,request):
        url=str(request.url).split('?')[0]
        def reply(data):
            return httpx.Response(200,json=data)
        if request.url.host=='api.github.com':
            assert request.headers['Authorization']=='Bearer fake'
            if request.method=='GET':
                return reply({'content':self.blob,'sha':str(self.version)})
            payload=json.loads(request.content)
            if self.conflict or payload['sha']!=str(self.version):
                return httpx.Response(409)
            self.blob=payload['content']
            self.version+=1
            return reply({'content':{'sha':str(self.version)}})
        if url==OAUTH:
            assert b'refresh_token=dummy' in request.content
            return reply({'access_token':'test'})
        assert request.headers['Authorization']=='Bearer test'
        if url==API+'channels':
            return reply({'items':[{'id':CHANNEL}]})
        if url==UPLOAD and request.method=='POST':
            self.count+=1
            self.current=None
            self.mode=json.loads(request.content)['status']['privacyStatus']
            self.total=int(request.headers['X-Upload-Content-Length'])
            return httpx.Response(200,headers={'location':self.uri})
        if str(request.url)==URI and request.method=='PUT':
            if request.content:
                self.chunks+=1
                assert self.total==len(request.content)
                self.current=f'video-{self.count}'
                if self.interrupt:
                    self.interrupt=False
                    raise httpx.ReadTimeout('lost acknowledgement')
            if not self.current:
                return httpx.Response(308)
            return reply({'id':self.current})
        if url==API+'videos':
            return reply({'items':[{'id':self.current,'snippet':{'channelId':CHANNEL},
                        'status':{'uploadStatus':'processed','privacyStatus':self.forced or self.mode}}]})
        if url==ANALYTICS:
            assert request.url.params['metrics']=='engagedViews,averageViewPercentage'
            return reply({'rows':[[150,68.0]]})
        raise AssertionError('Unplanned HTTP route')

    def ledger(self):
        return Ledger(self.client,self.env)

    def api(self):
        return YouTube(self.client,SECRET,CHANNEL)

    def cycle(self,index=0,mode='private',render=lambda x:b'test film bytes'):
        return run(self.ledger(),self.api(),mode,render,NOW+timedelta(days=index))


class Tests(unittest.TestCase):
    def setUp(self):
        self.s=FakeServices()
        self.addCleanup(self.s.client.close)

    def test_layout_and_metadata(self):
        self.assertEqual(len(LESSONS),18)
        for n,it in enumerate([TRIAL]+LESSONS):
            self.assertNotRegex(it.title+it.description,'[<>]')
            self.assertLessEqual(len(it.title),100)
            self.assertLessEqual(len(it.description.encode()),5000)
            for t in (0,6,10,14,18):
                self.assertEqual(frame(it,n,t).size,(1080,1920))

    def test_token(self):
        self.assertEqual(credentials(base64.b64encode(SECRET.encode()).decode()),credentials(SECRET))
        with self.assertRaises(ValueError):
            credentials('bad!!!')

    def test_wrong_channel(self):
        with self.assertRaisesRegex(RuntimeError,'mismatch'):
            YouTube(self.s.client,SECRET,'UC'+'x'*22)
        self.assertEqual(self.s.count,0)

    def test_no_unverified_channel(self):
        with self.assertRaisesRegex(RuntimeError,'trial'):
            self.s.cycle(1,'public')
        self.assertEqual(self.s.count,0)

    def test_encryption_and_date(self):
        self.assertIn('VERIFIED',self.s.cycle())
        self.assertNotIn(b'video-1',base64.b64decode(self.s.blob))
        self.assertIn('SKIP',self.s.cycle(0,'public'))
        self.assertIn('SKIP',self.s.cycle(1))
        self.assertEqual(self.s.count,1)
        self.s.env['TRACE_KEY']=Fernet.generate_key().decode()
        with self.assertRaises(InvalidToken):
            self.s.ledger()

    def test_wrong_visibility_recovers_without_upload(self):
        self.s.forced='public'
        with self.assertRaisesRegex(RuntimeError,'visibility'):
            self.s.cycle()
        self.s.forced=None
        self.assertIn('VERIFIED',self.s.cycle())
        self.assertEqual(self.s.chunks,1)

    @patch('studio.youtube.time.sleep')
    def test_lost_acknowledgement(self,sleep):
        self.s.interrupt=True
        self.assertIn('VERIFIED',self.s.cycle())
        self.assertEqual(self.s.chunks,1)

    def test_conflict_blocks_send(self):
        self.s.conflict=True
        with self.assertRaisesRegex(RuntimeError,'409'):
            self.s.cycle()
        self.assertEqual(self.s.chunks,0)

    def test_unexpected_destination(self):
        self.s.uri='https://example.org/upload/youtube/v3/videos'
        with self.assertRaises(ValueError):
            self.s.cycle()
        self.assertEqual(self.s.chunks,0)

    def test_resume_partial_upload(self):
        with patch.object(YouTube,'transfer',side_effect=RuntimeError('lost runner')):
            with self.assertRaises(RuntimeError):
                self.s.cycle()
        with self.assertRaisesRegex(RuntimeError,'identical'):
            self.s.cycle(render=lambda item:b'changed')
        self.assertIn('VERIFIED',self.s.cycle())
        self.assertEqual(self.s.count,1)

    def test_crash_after_upload(self):
        original=Ledger.save
        def fail_second(ledger):
            if 'id' in ledger.state['records'][0]:
                raise RuntimeError('crash')
            original(ledger)
        with patch.object(Ledger,'save',fail_second):
            with self.assertRaisesRegex(RuntimeError,'crash'):
                self.s.cycle()
        self.assertIn('VERIFIED',self.s.cycle())
        self.assertEqual(self.s.chunks,1)

    def test_small_or_tied_samples(self):
        api=Mock()
        rows=[dict(topic=l.topic,id=l.key,day='2026-10-10') for l in LESSONS[:12]]
        for value in ([99,90],[200,70],None):
            api.measure.return_value=value
            self.assertIsNone(winner(rows,api,NOW.date()))
        api.measure.side_effect=lambda key,day:[200,90 if key in {x.key for x in LESSONS if x.topic=='Objects'} else 70]
        self.assertEqual(winner(rows,api,NOW.date()),'Objects')

    def test_topic_selection(self):
        self.s.cycle()
        for n in range(1,13):
            self.s.cycle(n*3,'public')
        def measure(key,day):
            index=int(key.split('-')[1])-2
            return [111,87 if LESSONS[index].topic=='Objects' else 68]
        with patch.object(YouTube,'measure',side_effect=measure):
            self.assertIn('removal',self.s.cycle(42,'public'))

    def test_exhaustion(self):
        self.s.cycle()
        for i in range(1,19):
            self.assertIn('VERIFIED',self.s.cycle(i*2,'public'))
        self.assertIn('STOP',self.s.cycle(40,'public'))
        self.assertEqual(len({r['code'] for r in self.s.ledger().state['records']}),19)
        self.assertEqual(self.s.chunks,19)


if __name__=='__main__':
    unittest.main()
