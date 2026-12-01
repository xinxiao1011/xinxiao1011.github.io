from PIL import Image, ImageDraw, ImageFont
import os
OUT='_checks'
def F(sz):
    for p in ['C:/Windows/Fonts/msyhbd.ttc','C:/Windows/Fonts/msyh.ttc','C:/Windows/Fonts/simhei.ttf']:
        if os.path.exists(p):
            try: return ImageFont.truetype(p, sz)
            except Exception: pass
    return ImageFont.load_default()

CELL=(548,448); PADX=14; PADY=10; HEAD=64; CAP=34
COLS=2; ROWS=3
W=PADX+COLS*(CELL[0]+PADX)
H=HEAD+ROWS*(CELL[1]+CAP+PADY)+PADY
img=Image.new('RGB',(W,H),(15,20,28))
d=ImageDraw.Draw(img)
for y in range(HEAD):
    d.line([(0,y),(W,y)],fill=(23+int(y*0.25),32+int(y*0.3),46+int(y*0.35)))
d.text((18,10),'末端放置台 · 吸盘与夹爪全部下架（第 106 轮）',font=F(23),fill=(235,244,255))
d.text((18,40),'删除：吸盘本体 48,154 面 · 固定盘 2 件 · 夹爪本体+爪指 5 件 · 原配气爪 9 件　|　补回：吸盘位封板（同材质，齐平）',
       font=F(14),fill=(150,175,205))

panels=[
 ('_tbl105_v_under.png','① 改前 · 台板腹下：吸盘 + 夹爪各一份',(255,170,150)),
 ('p106_under.png',      '② 改后 · 同机位：全部消失，腹下干净',(140,255,190)),
 ('_tbl105_v_cup.png',   '③ 改前 · 吸盘位：白色固定盘 + Φ20 孔',(255,214,140)),
 ('p106_cup.png',        '④ 改后 · 同机位：封板与台面齐平',(140,220,255)),
 ('_tbl105_v_top.png',   '⑤ 改前 · 台面俯视：固定盘凸出台面 3 mm',(255,214,140)),
 ('p106_top.png',        '⑥ 改后 · 台面俯视：一块平封板，无凸起',(190,180,255)),
]
for i,(fn,cap,col) in enumerate(panels):
    r,c=divmod(i,COLS)
    x=PADX+c*(CELL[0]+PADX); y=HEAD+r*(CELL[1]+CAP+PADY)
    p=os.path.join(OUT,fn)
    if not os.path.exists(p):
        print('miss',fn); continue
    im=Image.open(p).convert('RGB')
    tw,th=CELL
    sr=im.width/im.height; tr=tw/th
    if sr>tr:
        nh=im.height; nw=int(nh*tr); im=im.crop(((im.width-nw)//2,0,(im.width-nw)//2+nw,nh))
    else:
        nw=im.width; nh=int(nw/tr); im=im.crop((0,(im.height-nh)//2,nw,(im.height-nh)//2+nh))
    im=im.resize(CELL,Image.LANCZOS)
    d.rectangle([x-1,y-1,x+tw,y+th],outline=(48,62,82))
    img.paste(im,(x,y))
    d.text((x+2,y+th+8),cap,font=F(15),fill=col)

img.save(os.path.join(OUT,'tools106_cup_grip_removed.png'))
print(img.size)
