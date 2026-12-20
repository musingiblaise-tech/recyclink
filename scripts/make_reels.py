#!/usr/bin/env python3
"""Build short vertical clips for SUKURA Reels from the editorial stills.

Each clip is a slow camera move over a real photograph, produced locally with
ffmpeg. No stock video is passed off as user content: seeded reels are flagged
as demonstration records by the seed script.
"""
import os
import subprocess
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
IMG = "/workspace/project/public/img"
OUT = "/workspace/project/public/reels"
os.makedirs(OUT, exist_ok=True)

JOBS = [
    ("poster-reel-1.jpg", "reel-1.mp4", "in"),
    ("poster-reel-2.jpg", "reel-2.mp4", "out"),
    ("poster-reel-3.jpg", "reel-3.mp4", "in"),
    ("poster-reel-4.jpg", "reel-4.mp4", "out"),
    ("poster-reel-5.jpg", "reel-5.mp4", "in"),
    ("poster-reel-6.jpg", "reel-6.mp4", "out"),
]

for src, dest, mode in JOBS:
    src_path = os.path.join(IMG, src)
    if not os.path.exists(src_path):
        print("missing", src)
        continue
    z = "1.001+0.0009*on" if mode == "in" else "1.12-0.0008*on"
    vf = (
        "scale=2160:-2,"
        f"zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=150:s=720x1280:fps=25,"
        "format=yuv420p"
    )
    cmd = [
        FFMPEG, "-y", "-loop", "1", "-i", src_path,
        "-vf", vf, "-t", "6", "-an",
        "-c:v", "libx264", "-crf", "27", "-preset", "veryfast",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        os.path.join(OUT, dest),
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print("fail", dest, r.stderr[-400:])
    else:
        print("ok", dest, round(os.path.getsize(os.path.join(OUT, dest)) / 1024), "KB")
