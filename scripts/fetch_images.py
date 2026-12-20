#!/usr/bin/env python3
"""Fetch candidate imagery from Wikimedia Commons (freely licensed) for design review."""
import json, os, re, sys, urllib.parse, urllib.request
from PIL import Image, ImageDraw

UA = {"User-Agent": "SUKURA-design/1.0 (local development; contact dev@example.com)"}
API = "https://commons.wikimedia.org/w/api.php"

QUERIES = {
 "hero": "Kigali city skyline",
 "market": "plastic bottles recycling collection",
 "fashion": "second hand clothing market",
 "business": "recycling sorting facility workers",
 "intel": "recycling conveyor sorting plant",
 "reels": "video camera filming",
 "impact": "Rwanda green hills landscape",
 "pet": "PET plastic bottles bales",
 "cardboard": "cardboard bales recycling",
 "metal": "aluminium cans recycling",
 "glass": "glass bottles recycling",
 "textile": "textile waste fabric pile",
 "ewaste": "electronic waste circuit boards",
 "organic": "compost organic waste",
 "paper": "waste paper recycling",
 "hdpe": "plastic containers recycling",
 "denim": "denim jacket",
 "bag": "handmade fabric bag",
 "dress": "african print dress",
 "shoes": "second hand shoes",
 "rack": "clothing store rack",
 "logistics": "cargo truck africa",
 "tailor": "tailor sewing machine africa",
 "kigali": "Kigali market",
}

BAD = re.compile(r"(map|logo|diagram|chart|poster|sign|document|screenshot|drawing|graph|icon|seal|coat of arms|flag)", re.I)

def api(params):
    url = API + "?" + urllib.parse.urlencode(params)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return json.load(r)

def search(term, limit=12):
    try:
        data = api({"action":"query","generator":"search","gsrsearch":f"filetype:bitmap {term}",
                    "gsrnamespace":"6","gsrlimit":str(limit),"prop":"imageinfo",
                    "iiprop":"url|mime|size|extmetadata","iiurlwidth":"1600","format":"json"})
    except Exception as e:
        print("ERR", term, e); return []
    pages = (data.get("query") or {}).get("pages") or {}
    out=[]
    for p in pages.values():
        ii=(p.get("imageinfo") or [{}])[0]
        if not ii.get("thumburl"): continue
        if ii.get("mime") not in ("image/jpeg","image/png"): continue
        w,h=ii.get("width",0),ii.get("height",0)
        if w<1200: continue
        ar=w/max(h,1)
        if ar<0.9 or ar>2.4: continue
        if BAD.search(p["title"]): continue
        meta=ii.get("extmetadata") or {}
        out.append({"title":p["title"],"url":ii["thumburl"],"w":w,"h":h,
                    "license":(meta.get("LicenseShortName") or {}).get("value",""),
                    "artist":re.sub("<[^>]+>","",(meta.get("Artist") or {}).get("value","")).strip(),
                    "page":"https://commons.wikimedia.org/wiki/"+urllib.parse.quote(p["title"].replace(" ","_"))})
    return out

def main():
    manifest={}
    for key,term in QUERIES.items():
        cands=search(term)
        cands.sort(key=lambda c: -min(c["w"],3000))
        picked=cands[:3]
        manifest[key]=[]
        for i,c in enumerate(picked):
            path=f"/tmp/cand/{key}-{i}.jpg"
            try:
                with urllib.request.urlopen(urllib.request.Request(c["url"],headers=UA),timeout=60) as r, open(path,"wb") as f:
                    f.write(r.read())
                c["local"]=path; manifest[key].append(c)
                print(f"{key}-{i}: {c['title'][:70]} [{c['license']}]")
            except Exception as e:
                print("DL ERR",key,i,e)
    json.dump(manifest,open("/tmp/cand/manifest.json","w"),indent=1)
    # contact sheets
    keys=list(manifest)
    for sheet_i in range(0,len(keys),8):
        group=keys[sheet_i:sheet_i+8]
        cell=(380,260); cols=3
        rows=(len(group)*3+cols-1)//cols
        sheet=Image.new("RGB",(cols*cell[0], rows*(cell[1]+22)),(245,245,242))
        d=ImageDraw.Draw(sheet)
        n=0
        for k in group:
            for i,c in enumerate(manifest[k]):
                try: im=Image.open(c["local"]).convert("RGB")
                except: continue
                im.thumbnail((cell[0]-8,cell[1]-8))
                x=(n%cols)*cell[0]; y=(n//cols)*(cell[1]+22)
                sheet.paste(im,(x+4,y+4))
                d.text((x+6,y+cell[1]+4),f"{k}-{i}",fill=(20,30,25))
                n+=1
        sheet.save(f"/tmp/cand/sheet{sheet_i//8}.jpg",quality=82)
        print("sheet",sheet_i//8)

main()
