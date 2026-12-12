"""Portrait motion graphics, original synthesized score and export checks."""
import functools
import hashlib
import io
import json
import math
import os
from pathlib import Path

import subprocess
import tempfile
import tokenize
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W,H,FPS = 1080,1920,24
ANSWER_B = {1,2,5,7,10,12,13,16,17}
CUTS = (0, 4.8, 8.5, 12.2, 15.9, 20.5)
INK, DARK, VIOLET = '#17162E', '#24213E', '#6033D3'
LIME, PAPER, PEACH = '#C8FF77', '#F5F3EE', '#FF9974'
PALETTE = {'Objects':VIOLET, 'Sequences':'#006F66', 'Logic':'#B74226'}
FONTS = Path(os.environ.get('TRACE_FONTS','/usr/share/fonts/truetype/dejavu'))


@functools.lru_cache(None)
def font(size, mono=False, bold=True):
    face = 'DejaVuSans' + ('Mono' if mono else '') + ('-Bold' if bold else '')
    return ImageFont.truetype(str(FONTS/(face+'.ttf')), size)


def label(d,x,y,s,sz,c=INK,mono=False,anchor='lm',width=None,bold=True):
    f = font(sz,mono,bold)
    if width:
        while f.getlength(s) > width and sz > 30:
            sz -= 1
            f = font(sz,mono,bold)
        if f.getlength(s) > width+1:
            raise ValueError('Text too wide: '+s)
    d.text((x,y),s,font=f,anchor=anchor,fill=c)


def block(d, y, s, size, c, width=870):
    for sz in range(size,34,-1):
        f = font(sz)
        lines = ['']
        for word in s.split():
            trial = (lines[-1]+' '+word).strip()
            if f.getlength(trial) <= width:
                lines[-1] = trial
            else:
                lines.append(word)
        if len(lines)<=2:
            break
    if len(lines)>2:
        raise ValueError('Check wrapping: '+s)
    for i,line in enumerate(lines):
        label(d,78,y+i*round(sz*1.16),line,sz,c,width=width)


def ease(z):
    return 1-(1-min(1,max(0,z)))**3


def mascot(d,x,y,t,color):
    y+=round(6*math.sin(4*t))
    d.line((x+32,y-9,x+32,y+8),INK,6)
    d.ellipse((x+26,y-16,x+38,y-4),PEACH,INK,3)
    d.rounded_rectangle((x-5,y+16,x+69,y+41),5,INK)
    d.rounded_rectangle((x,y,x+64,y+54),14,color,INK,5)
    for a in [16,40]:
        d.rounded_rectangle((x+a,y+17,x+a+8,y+(20 if t%3<0.13 else 33)),4,LIME)
    d.line((x+26,y+40,x+38,y+40),LIME,3)


@functools.lru_cache(10)
def page(item, number):
    color = PALETTE[item.topic]
    im = Image.new('RGB',(W,H),PAPER)
    d = ImageDraw.Draw(im)
    for x in range(12,W,32):
        for y in range(0,196,32):
            d.ellipse((x,y,x+2,y+2),'#D4CFDF')
    label(d,168,151,'TRACE LAB',36,INK,True)
    label(d,928,151,f'PYTHON   /   {number:02}',32,color,True,'rm')
    block(d,264,item.hook,89,INK)
    d.rounded_rectangle((84,468,969,903),38,'#D3D0DC')
    d.rounded_rectangle((72,454,957,889),38,INK)
    for i,c in enumerate([PEACH,'#FFE291',LIME]):
        d.ellipse((116+i*36,500,134+i*36,518),c)
    label(d,898,511,item.topic.lower()+'.py',31,'#C6C1E2',True,'rm')
    d.line((108,550,917,550),'#3C3855',2)
    return im


def editor(d,item,line,progress):
    lines = item.code.splitlines()
    sz = min(55,int(710/(max(map(len,lines))*.605)))
    if sz < 36:
        raise ValueError('Code too small')
    f = font(sz,True)
    for i,s in enumerate(lines,1):
        y = 716+int(76*(i-(len(lines)+1)/2))
        if i==line:
            d.rounded_rectangle((98,y-36,112+int(810*progress),y+36),12,'#403864')
            d.rounded_rectangle((96,y-32,104,y+32),4,LIME)
        label(d,138,y,str(i),31,LIME if i==line else '#A19BBF',True,'mm')
        for tok in tokenize.generate_tokens(io.StringIO(s).readline):
            if not tok.string.strip():
                continue
            c = {tokenize.NUMBER:'#FFB492',tokenize.STRING:LIME,tokenize.OP:'#D2CFE9'}.get(tok.type,'#FFFFFF')
            if tok.string in {'or','and','True','print','range','iter','len','sum','zip','bool','list'}:
                c = '#B2C1FF'
            label(d,190+f.getlength(s[:tok.start[1]]),y,tok.string,sz,c,True)


def diagram(d,beat,dt,color):
    _,_,kind,left,right=beat
    y=1158
    p=ease(dt/.55)
    if kind=='alias':
        names=left.split()
        for i,name in enumerate(names):
            cy=y+(i*120-60 if len(names)>1 else 0)
            d.rounded_rectangle((105,cy-46,271,cy+46),22,INK)
            label(d,188,cy,name,50,LIME,True,'mm')
            pct=p if i==len(names)-1 else 1
            end=272+int(206*pct)
            ey=cy+int((y-cy)*pct)
            d.line((272,cy,end,ey),color,8)
            if pct>.94:
                d.polygon([(end+9,ey),(end-17,ey-15),(end-17,ey+15)],color)
        d.rounded_rectangle((495,y-92,921,y+92),31,color)
        for i,val in enumerate(right.split()):
            a=708+int((i-(len(right.split())-1)/2)*123)
            cy=y+int((1-p)*30) if i==len(right.split())-1 else y
            d.rounded_rectangle((a-54,cy-57,a+54,cy+57),16,LIME if i==2 else PAPER)
            label(d,a,cy,val,60,INK,True,'mm')
    elif kind=='strip':
        values=left.split()
        order=right.split()
        step=min(212,848//len(values))
        for i,val in enumerate(values):
            x=513+round((i-(len(values)-1)/2)*step)
            selected=str(i) in order
            delay=.28*order.index(str(i)) if selected else 0
            lit=selected and dt>delay
            lift=round(21*ease((dt-delay)/.3)) if lit else 0
            r=step//2-7
            d.rounded_rectangle((x-r,y-71-lift,x+r,y+71-lift),21,color if lit else '#E2DEEA')
            label(d,x,y-lift,val,61,'white' if lit else INK,True,'mm',2*r-16)
            if item_indexed(left):
                label(d,x,y+113,str(i),34,color,True,'mm')
    else:
        label(d,264,y,left,55,INK,True,'mm',368)
        d.line((467,y,478+int(98*p),y),color,9)
        if p>.9:
            d.polygon([(596,y),(566,y-20),(566,y+20)],color)
        d.rounded_rectangle((623,y-77,929,y+77),23,INK)
        if dt>.27:
            label(d,776,y,right,58,LIME,True,'mm',274)


def item_indexed(text):
    return text in {'A B C D E F','C O D E','A B A C','1 0 2','F a l s e'}


def frame(item,number,t):
    im=page(item,number).copy()
    d=ImageDraw.Draw(im)
    color=PALETTE[item.topic]
    mascot(d,78,123,t,color)
    stage=sum(t>=c for c in CUTS[1:-1])
    dt=t-CUTS[stage]
    p=ease(dt/.36)
    beat=item.beats[stage-1] if 1<=stage<=3 else None
    editor(d,item,beat[0] if beat else len(item.code.splitlines()) if stage==4 else 0,p)
    if stage==0:
        label(d,78,992,'What prints?',58)
        answers=[item.wrong,item.answer] if number in ANSWER_B else [item.answer,item.wrong]
        for i,s in enumerate(answers):
            x=77+i*443
            d.rounded_rectangle((x,1090,x+422,1260),29,'#FFFFFF',INK,4)
            d.rounded_rectangle((x+20,1108,x+76,1164),15,color)
            label(d,x+48,1136,'AB'[i],33,'white',True,'mm')
            label(d,x+220,1195,s,51,INK,True,'mm',385)
        label(d,78,1373,'PICK  A  OR  B',36,color,True)
        label(d,929,1373,f'{math.ceil(CUTS[1]-t)}s',40,INK,True,'rm')
        d.rounded_rectangle((78,1441,934,1464),11,'#DDD8EA')
        d.rounded_rectangle((78,1441,90+int(844*(1-t/CUTS[1])),1464),11,color)
    elif beat:
        label(d,78,983,f'TRACE   /   0{stage}',35,color,True)
        diagram(d,beat,dt,color)
        block(d,1366+int(18*(1-p)),beat[1],54,INK)
    else:
        label(d,78,987,'OUTPUT   /   '+('B' if number in ANSWER_B else 'A'),36,color,True)
        d.rounded_rectangle((76,1060,944,1260),33,color)
        label(d,510,1160+int(35*(1-p)),item.answer,91,'white',True,'mm',812)
        block(d,1364,item.takeaway,51,INK)
    for j in range(5):
        x=78+j*175
        d.rounded_rectangle((x,1563,x+158,1576),6,INK if j<stage else '#DBD7E3')
        if stage==j:
            d.rounded_rectangle((x,1563,x+8+int(150*dt/(CUTS[j+1]-CUTS[j])),1576),6,color)
    return im


def score(path,number):
    rate=44100
    mix=np.zeros(int(rate*CUTS[-1]))
    def note(start,pitch,length,gain):
        i=int(rate*start)
        t=np.arange(min(len(mix)-i,int(rate*length)))/rate
        f=440*2**((pitch-69)/12)
        phase=2*np.pi*f*t
        tone=np.sin(phase+.29*np.sin(phase*2)*np.exp(-9*t))+.17*np.sin(phase*3)
        env=(1-np.exp(-220*t))*np.exp(-4*t/length)*np.minimum(1,(length-t)*30)
        mix[i:i+len(t)] += gain*tone*env
    root=[48,50,45][number%3]
    for i in range(41):
        offset=[0,5,-3,7][(i//8)%4]
        if i%4==0:
            note(i/2,root+offset-12,1.45,.27)
            note(i/2,root+offset+7,1.9,.08)
        note(i/2,root+offset+[12,19,16,24,19,16,14,19][i%8],.39,.075 if i%2 else .13)
    for i,c in enumerate(CUTS[:-1]):
        for j,n in enumerate(([0,4,7,12] if i==4 else [0,7])):
            note(c+j*.098,root+12+n,.76,.23)
    for i in range(3):
        note(1.8+i,root+31,.09,.16)
    with wave.open(str(path),'wb') as w:
        w.setparams((1,2,rate,0,'NONE','NONE'))
        w.writeframes((mix/np.abs(mix).max()*25600).astype('<i2').tobytes())


def verify(path):
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',path]))
    v,a=info['streams']
    if (v['codec_name'],v['width'],v['height'],v['pix_fmt'],a['codec_name'])!=('h264',W,H,'yuv420p','aac'):
        raise ValueError('Unexpected stream format')
    if any(abs(float(s['duration'])-CUTS[-1])>.1 for s in (v,a)):
        raise ValueError('Duration mismatch')
    def decode(*opts):
        return subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',path,*opts,'-'])
    audio=np.frombuffer(decode('-vn','-f','s16le'),'<i2').astype(float)
    if not 300 < np.sqrt(np.mean(audio**2)) < 20000:
        raise ValueError('Invalid sound level')
    frames=np.frombuffer(decode('-an','-vf','fps=1,scale=54:96,format=gray','-f','rawvideo'),np.uint8).reshape(-1,96,54)
    if len(frames)<20 or min(frames.std(axis=(1,2)))<20 or len({f.tobytes() for f in frames})<8:
        raise ValueError('Empty, flat or frozen output')
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def render(item,number,target):
    target=Path(target)
    target.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as td:
        audio=Path(td)/'music.wav'
        out=Path(td)/'out.mp4'
        score(audio,number)
        args=['ffmpeg','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}',
              '-r',str(FPS),'-i','-','-i',str(audio),'-c:v','libx264','-preset','veryfast',
              '-crf','17','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',str(out)]
        with subprocess.Popen(args,stdin=subprocess.PIPE) as proc:
            for i in range(round(CUTS[-1]*FPS)):
                proc.stdin.write(frame(item,number,i/FPS).tobytes())
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError('Video encoder failed')
        digest=verify(out)
        out.replace(target)
        return digest
