#!/usr/bin/env python3
"""Crop, grade and export the SUKURA image set, plus a credits manifest."""
import json, os, re, urllib.parse, urllib.request
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

UA = {"User-Agent": "SUKURA-design/1.0 (dev@example.com)"}
OUT = "/workspace/project/public/img"
os.makedirs(OUT, exist_ok=True)
manifest = json.load(open("/tmp/cur/manifest.json"))

# Poly Haven scans were downloaded separately; register them as CC0 records.
for name in os.listdir("/tmp/cur"):
    if name.startswith("ph_") and name.endswith(".jpg"):
        rec = {
            "local": os.path.join("/tmp/cur", name),
            "title": "Poly Haven material scan", "artist": "Poly Haven contributors",
            "license": "CC0", "source": "https://polyhaven.com/textures",
        }
        manifest[name[:-4]] = [rec]
        manifest[name[3:-4]] = [rec]

SPECIAL = {
    "reels": ("/tmp/cand/reels-1.jpg", "File:2016 Operator kamery w czasie pracy.JPG", "CC BY-SA 4.0"),
    "ewaste": ("/tmp/cur/ewaste.jpg", "File:0ld keyboards.JPG", "Wikimedia Commons licence"),
}
for key, (path, title, lic) in SPECIAL.items():
    if os.path.exists(path):
        manifest[key] = [{
            "local": path, "title": title, "artist": "Wikimedia Commons contributor",
            "license": lic, "page": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")),
        }]

# Extra specific files for gaps.
EXTRA = {
    "ewaste": "File:0ld keyboards.JPG",
    "tailor": "File:Male tailor.jpg",
    "truck": "File:Cargo Truck.jpg",
    "facility": "File:2009-07-05 Glass pile at Strategic Materials.jpg",
    "petbottles": "File:Plastic bottles in a recycling bin.jpg",
}
def fetch_title(title, key):
    p = {"action": "query", "titles": title, "prop": "imageinfo",
         "iiprop": "url|mime|size|extmetadata", "iiurlwidth": "1600", "format": "json"}
    try:
        d = json.load(urllib.request.urlopen(urllib.request.Request(
            "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(p), headers=UA), timeout=40))
    except Exception as e:
        print("ERR", key, e); return None
    for pg in (d.get("query") or {}).get("pages", {}).values():
        ii = (pg.get("imageinfo") or [{}])[0]
        if not ii.get("thumburl"):
            continue
        path = f"/tmp/cur/{key}.jpg"
        try:
            open(path, "wb").write(urllib.request.urlopen(urllib.request.Request(ii["thumburl"], headers=UA), timeout=60).read())
        except Exception as e:
            print("DL ERR", key, e); return None
        meta = ii.get("extmetadata") or {}
        rec = {"local": path, "title": pg["title"], "url": ii["thumburl"], "w": ii.get("width"), "h": ii.get("height"),
               "license": (meta.get("LicenseShortName") or {}).get("value", ""),
               "artist": re.sub("<[^>]+>", "", (meta.get("Artist") or {}).get("value", "")).strip(),
               "page": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(pg["title"].replace(" ", "_"))}
        manifest[key] = [rec]
        print("extra", key, rec["title"])
        return rec
    print("not found", key, title)
    return None

for k, t in EXTRA.items():
    if k not in manifest or not manifest[k]:
        fetch_title(t, k)

def pick(key, idx=0):
    items = manifest.get(key) or []
    if not items:
        return None
    return items[min(idx, len(items) - 1)]

def grade(im):
    im = ImageOps.exif_transpose(im).convert("RGB")
    im = ImageEnhance.Color(im).enhance(0.96)
    im = ImageEnhance.Contrast(im).enhance(1.04)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=55, threshold=3))
    return im

def export(key, idx, dest, w, h, focus=0.5):
    rec = pick(key, idx)
    if not rec:
        print("MISSING", key, dest); return None
    try:
        im = grade(Image.open(rec["local"]))
    except Exception as e:
        print("OPEN ERR", key, e); return None
    im = ImageOps.fit(im, (w, h), method=Image.LANCZOS, centering=(0.5, focus))
    im.save(os.path.join(OUT, dest), "JPEG", quality=84, optimize=True, progressive=True)
    return rec

JOBS = [
    ("rwanda", 3, "hero-rwanda.jpg", 2200, 1240, 0.45),
    ("rwanda", 0, "impact-hills.jpg", 1400, 1000, 0.5),
    ("alu", 1, "div-market.jpg", 1000, 750, 0.45),
    ("clothes", 3, "div-fashion.jpg", 1000, 750, 0.5),
    ("paper", 1, "div-business.jpg", 1000, 750, 0.5),
    ("kigali", 1, "div-intelligence.jpg", 1000, 750, 0.5),
    ("film", 0, "div-reels.jpg", 1000, 750, 0.45),

    ("alu", 1, "mat-pet.jpg", 1200, 900, 0.5),
    ("ph_weathered_pvc_tank", 0, "mat-hdpe.jpg", 1200, 900, 0.5),
    ("paper", 1, "mat-cardboard.jpg", 1200, 900, 0.5),
    ("paper", 3, "mat-paper.jpg", 1200, 900, 0.5),
    ("alu", 2, "mat-aluminium.jpg", 1200, 900, 0.5),
    ("ph_corrugated_iron", 0, "mat-steel.jpg", 1200, 900, 0.5),
    ("glass", 0, "mat-glass.jpg", 1200, 900, 0.5),
    ("ewaste", 0, "mat-ewaste.jpg", 1200, 900, 0.5),
    ("compost", 2, "mat-organic.jpg", 1200, 900, 0.5),
    ("ph_wood_chips", 0, "mat-compost.jpg", 1200, 900, 0.5),
    ("ph_rubble", 0, "mat-aggregate.jpg", 1200, 900, 0.5),
    ("ph_denim_fabric_03", 0, "mat-denim.jpg", 1200, 900, 0.5),
    ("ph_rough_linen", 0, "mat-linen.jpg", 1200, 900, 0.5),
    ("ph_wool_boucle", 0, "mat-wool.jpg", 1200, 900, 0.5),
    ("ph_floral_jacquard", 0, "mat-jacquard.jpg", 1200, 900, 0.5),
    ("ph_crepe_satin", 0, "mat-satin.jpg", 1200, 900, 0.5),

    ("ph_weathered_pvc_tank", 0, "prod-lumber.jpg", 1200, 900, 0.6),
    ("ph_rubble", 0, "prod-blocks.jpg", 1200, 900, 0.4),
    ("ph_forest_ground_05", 0, "prod-compost.jpg", 1200, 900, 0.5),

    ("ph_denim_fabric_03", 0, "fash-denim-tote.jpg", 1000, 1250, 0.5),
    ("ph_rough_linen", 0, "fash-linen-shirt.jpg", 1000, 1250, 0.5),
    ("ph_ribbed_corduroy", 0, "fash-corduroy-jacket.jpg", 1000, 1250, 0.5),
    ("ph_floral_jacquard", 0, "fash-jacquard-dress.jpg", 1000, 1250, 0.5),
    ("ph_crepe_satin", 0, "fash-satin-scarf.jpg", 1000, 1250, 0.5),
    ("ph_wool_boucle", 0, "fash-wool-coat.jpg", 1000, 1250, 0.5),
    ("ph_hessian_230", 0, "fash-hessian-bag.jpg", 1000, 1250, 0.5),
    ("ph_gingham_check", 0, "fash-gingham-apron.jpg", 1000, 1250, 0.5),
    ("ph_poly_wool_herringbone", 0, "fash-herringbone-blazer.jpg", 1000, 1250, 0.5),
    ("ph_terry_cloth", 0, "fash-terry-set.jpg", 1000, 1250, 0.5),

    ("clothes", 1, "ed-market.jpg", 1600, 1000, 0.45),
    ("clothing", 1, "ed-rack.jpg", 1600, 1000, 0.45),
    ("clothing", 2, "ed-store.jpg", 1600, 1000, 0.5),
    ("clothes", 2, "ed-clothes.jpg", 1600, 1000, 0.5),
    ("clothes", 3, "ed-warehouse.jpg", 1600, 1000, 0.5),
    ("paper", 1, "ed-cardboard.jpg", 1600, 1000, 0.5),
    ("paper", 3, "ed-truck.jpg", 1600, 1000, 0.5),
    ("kigali", 1, "ed-kigali.jpg", 1600, 1000, 0.5),
    ("plastic", 3, "ed-waste.jpg", 1600, 1000, 0.5),
    ("facility", 0, "ed-facility.jpg", 1600, 1000, 0.5),
    ("truck", 0, "ed-logistics.jpg", 1600, 1000, 0.5),

    # Reel posters (portrait)
    ("alu", 1, "poster-reel-1.jpg", 720, 1280, 0.45),
    ("glass", 0, "poster-reel-2.jpg", 720, 1280, 0.5),
    ("clothes", 3, "poster-reel-3.jpg", 720, 1280, 0.5),
    ("ph_denim_fabric_03", 0, "poster-reel-4.jpg", 720, 1280, 0.5),
    ("paper", 1, "poster-reel-5.jpg", 720, 1280, 0.5),
    ("rwanda", 0, "poster-reel-6.jpg", 720, 1280, 0.5),
]

credits = {}
for key, idx, dest, w, h, focus in JOBS:
    rec = export(key, idx, dest, w, h, focus)
    if rec:
        credits[dest] = {"title": rec["title"], "artist": rec.get("artist") or "Unknown",
                         "license": rec.get("license") or "See source", "source": rec.get("page")}
        print("ok", dest)
    else:
        print("skip", dest)

# Poly Haven textures are CC0; record that explicitly.
for dest in list(credits):
    if dest.startswith(("div-intelligence", "mat-hdpe", "mat-steel", "mat-denim", "mat-linen", "mat-wool",
                        "mat-jacquard", "mat-satin", "prod-lumber", "prod-blocks", "prod-compost",
                        "fash-", "poster-reel-4")):
        credits[dest] = {"title": "Poly Haven material scan", "artist": "Poly Haven contributors",
                         "license": "CC0", "source": "https://polyhaven.com/textures"}

json.dump({"images": credits}, open("/workspace/project/server/data/credits.json", "w"), indent=1)
print("credits", len(credits))
