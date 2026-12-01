from PIL import Image, ImageDraw, ImageFont
import os
OUT='_checks'
def F(sz):
    for p in ['C:/Windows/Fonts/msyhbd.ttc','C:/Windows/Fonts/msyh.ttc','C:/Windows/Fonts/simhei.ttf']:
        if os.path.exists(p):
            try: return ImageFont.truetype(p, sz)
            except Exception: pass
    return ImageFont.load_default()

CELL=(560,458); PADX=14; PADY=10; HEAD=64; CAP=34
COLS=3; ROWS=2
W=PADX+COLS*(CELL[0]+PADX)
H=HEAD+ROWS*(CELL[1]+CAP+PADY)+PADY
img=Image.new('RGB',(W,H),(15,20,28))
d=ImageDraw.Draw(img)
# 渐变标题条
for y in range(HEAD):
    c=(23+int(y*0.25),32+int(y*0.3),46+int(y*0.35))
    d.line([(0,y),(W,y)],fill=c)
d.text((18,10),'末端放置台 · 按用户 STL 整台重建（第 105 轮）',font=F(22),fill=(235,244,255))
d.text((18,38),'362.26 × 200.00 × 180.00 mm  ·  新台体 272,887 面  ·  撤掉旧件 46 件 / 314,203 面  ·  包围盒与原台逐位相同',
       font=F(14),fill=(150,175,205))

panels=[
 ('_tbl105_iso.png',      '① STL 源文件：自带旧吸盘/旧夹爪/旧固定盘',      (255,214,140)),
 ('_tbl105_old_iso.png',  '② 旧模型台体：46 件 / 314,203 面',          (255,170,150)),
 ('_tbl105_new_iso.png',  '③ 新台体：1 件 / 272,887 面（同机位）',            (140,255,190)),
 ('_tbl105_v_top.png',    '④ 新台体俯视：两个安装座 / 三块定位块',    (140,220,255)),
 ('_tbl105_v_under.png',  '⑤ 新台体腹下：吸盘与夹爪各一份，无旧件残留',(190,180,255)),
 ('_tbl105_new_cup.png',  '⑥ 吸盘位特写：固定盘顶面 2.1274，吸盘板贴 2.0797',(255,215,250)),
]
for i,(fn,cap,col) in enumerate(panels):
    r,c=divmod(i,COLS)
    x=PADX+c*(CELL[0]+PADX); y=HEAD+r*(CELL[1]+CAP+PADY)
    p=os.path.join(OUT,fn)
    if not os.path.exists(p): continue
    im=Image.open(p).convert('RGB')
    # 等比裁到 CELL 比例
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

img.save(os.path.join(OUT,'place105_before_after.png'))
print(img.size)
