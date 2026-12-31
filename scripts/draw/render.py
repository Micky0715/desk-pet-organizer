"""Edit Windows recordings directly, keeping a source timestamp for every output frame."""
import argparse
from functools import lru_cache
import json
import os
from pathlib import Path
import subprocess
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from decode import ffmpeg, read_display

INK = "#14382f"
GREEN = "#16634d"
RUST = "#c34b1b"
CREAM = "#fffaf0"
MINT = "#d8f2df"


class Footage:
    """Two captured frames at a time. No motion interpolation or image generation."""
    def __init__(self, path):
        self.frames = read_display(path)
        self.t, _, raw = next(self.frames)
        self.last = -1
        self.a = raw.copy()
        self.b = None
        self.more = True
        self.path = path

    def get(self, ms):
        if ms < self.last or ms < 0:
            raise ValueError("Use a new shot for backwards seeks")
        self.last = ms
        while True:
            if self.more and self.b is None:
                try:
                    self.tick, _, self.b = next(self.frames)
                except StopIteration:
                    self.more = False
            if not self.more:
                if ms > self.t+19:
                    raise ValueError(f"{self.path.name}: {ms} extends past {self.t}")
                return self.t, self.a
            if ms <= self.tick:
                return (self.t, self.a) if ms-self.t <= self.tick-ms else (self.tick, self.b)
            self.t = self.tick
            np.copyto(self.a, self.b)
            self.b = None


def value(keys, frame, smooth):
    if frame <= keys[0][0]:
        return keys[0][1:]
    for a, b in zip(keys, keys[1:]):
        assert a[0] < b[0] and len(a) == len(b)
        if frame <= b[0]:
            t = (frame-a[0])/(b[0]-a[0])
            if smooth:
                t = t*t*(3-2*t)
            return [x+(y-x)*t for x, y in zip(a[1:], b[1:])]
    return keys[-1][1:]


def shot_time(shot, frame, fps):
    if "time" in shot:
        return value(shot["time"], frame, False)[0]
    return shot["ms"] + (frame-shot["start"]) * (1000/fps) * shot.get("speed", 1)


def crop(image, view, width, height, bottom=0):
    """Only reframe complete monitor pixels. No foreground matte or moving sprite."""
    ih, iw = image.shape[:2]
    cx, cy, w = view
    h = w*height/width
    if w > iw+.05 or h > ih-bottom+.05 or min(w,h) <= 0:
        raise ValueError(f"Camera outside source: {view}, {w}x{h} for {iw}x{ih-bottom}")
    x = max(0., min(cx-w*.5, iw-w))
    y = max(0., min(cy-h*.5, ih-h-bottom))
    region = [round(v, 2) for v in (x, y, w, h)]
    if abs(round(x)-x)+abs(round(y)-y)+abs(round(w)-w)+abs(round(h)-h) < .002:
        pixels = image[round(y):round(y+h), round(x):round(x+w)]
        if width != round(w) or height != round(h):
            pixels = cv2.resize(pixels, (width,height), interpolation=cv2.INTER_AREA if w > width else cv2.INTER_CUBIC)
    else:
        z = w/width
        matrix = np.float32([[z, 0, x+.5*z-.5], [0, z, y+.5*z-.5]])
        pixels = cv2.warpAffine(image, matrix, (width,height),
                                flags=cv2.WARP_INVERSE_MAP|cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return cv2.cvtColor(pixels, cv2.COLOR_BGRA2BGR), region


@lru_cache(None)
def font(size, weight=800, which="sc"):
    folder = Path(os.environ.get("TIDYPET_FONTS", Path(os.environ.get("WINDIR", "C:/Windows"))/"Fonts"))
    faces = {"sc": "NotoSansSC-VF.ttf", "book": "georgiab.ttf", "en": "segoeuib.ttf", "label": "seguisb.ttf"}
    face = ImageFont.truetype(str(folder / faces[which]), size)
    if which == "sc":
        face.set_variation_by_axes([weight])
    return face


def rich(draw, left, y, text, face, width=0, dark=INK, accent=RUST):
    segments = text.split("*")
    size = sum(draw.textlength(word, font=face) for word in segments)
    x = left + ((width-size)/2 if width else 0)
    for i, word in enumerate(segments):
        if word:
            draw.text((round(x), y), word, anchor="lm", font=face, fill=accent if i%2 else dark)
            x += draw.textlength(word, font=face)
    return size


def overlay(img, rgba, x, y):
    tiles = np.asarray(rgba)
    col = tiles[:, :, 2::-1]
    a = tiles[:, :, 3:].astype(np.float32)/255
    target = img[y:y+rgba.height, x:x+rgba.width]
    if target.shape != col.shape:
        raise ValueError("Editorial label would be cropped")
    target[:] = np.rint(col*a+target*(1.-a)).astype(np.uint8)


@lru_cache(80)
def title(text, small, mode):
    if mode == "vertical":
        size = 85
        while font(size).getlength(text.replace("*","")) > 856:
            size -= 1
        head = font(size, 840)
        width = round(head.getlength(text.replace("*","")))+88
        height = 128
        tile = Image.new("RGBA", (width+48,height+48))
        shape = (24,20,width+24,height+20)
        ImageDraw.Draw(tile).rounded_rectangle((24,30,width+24,height+30),40,fill=(23,50,36,48))
        tile = tile.filter(ImageFilter.GaussianBlur(11))
        g = ImageDraw.Draw(tile)
        g.rounded_rectangle(shape,40,fill=CREAM)
        rich(g,24,79,text,head,width)
        return tile
    head, sub = font(36,760),font(24,700,"label")
    width = round(max(head.getlength(text.replace("*","")), sub.getlength(small)))+62
    height = 104 if small else 74
    tile = Image.new("RGBA",(width,height))
    g = ImageDraw.Draw(tile)
    g.rounded_rectangle((0,0,width-1,height-1),23,fill=(17,57,48,242))
    rich(g,29,32,text,head,0,"#fffaf0","#ffcf83")
    if small:
        g.text((30,74),small,font=sub,fill="#c8f3dc",anchor="lm")
    return tile


@lru_cache(4)
def signoff(vertical):
    if vertical:
        tile = Image.new("RGBA",(1056,253))
        g = ImageDraw.Draw(tile)
        g.text((528,56),"TidyPet",font=font(93,0,"book"),fill=GREEN,anchor="mm")
        g.text((528,151),"免费开源  ·  Windows",font=font(39,690),fill=INK,anchor="mm")
        g.text((528,215),"Micky0715/desk-pet-organizer",font=font(40,0,"label"),fill=GREEN,anchor="mm")
        return tile
    tile = Image.new("RGBA",(1000,220))
    g = ImageDraw.Draw(tile)
    g.text((500,68),"TidyPet",font=font(104,0,"book"),anchor="mm",fill=GREEN)
    g.text((500,175),"Draw it. Snap it. Bring it to life.",font=font(46,0,"label"),anchor="mm",fill=INK)
    return tile


@lru_cache(1)
def short_credit():
    tile = Image.new("RGBA", (800, 96))
    draw = ImageDraw.Draw(tile)
    draw.text((375, 43), "TidyPet", font=font(65, 0, "book"), anchor="rm", fill=GREEN)
    draw.ellipse((405, 42, 419, 56), fill=RUST)
    draw.text((454, 46), "免费开源", font=font(47, 740), anchor="lm", fill=INK)
    return tile


def caption(image, cue, mode):
    tile = title(cue["zh"], cue.get("en",""), mode)
    if mode == "vertical":
        overlay(image,tile,(1080-tile.width)//2-24,cue.get("y",118))
        if cue.get("credit"):
            overlay(image, short_credit(), 116, 1500)
    else:
        overlay(image,tile,cue.get("x",54),cue.get("y",41))


def base(w,h):
    buf = np.empty((h,w,3), np.uint8)
    buf[:] = (240,250,255)
    return buf


def scene(source, shot, n, plan):
    width, height = plan["width"],plan["height"]
    camera = value(shot["view"],n,True)
    mode = plan["mode"]
    bottom = shot.get("bottom",0)
    kind = shot.get("style","live")
    if kind == "end":
        frame = base(width,height)
        if mode == "vertical":
            box = (80,385,920,875)
            overlay(frame,signoff(True),12,1322)
        else:
            box = (579,292,762,566)
            overlay(frame,signoff(False),460,33)
            tile = Image.new("RGBA",(1512,150))
            g = ImageDraw.Draw(tile)
            g.text((756,39),"Micky0715/desk-pet-organizer",font=font(46,0,"en"),fill=GREEN,anchor="mm")
            g.text((756,105),"Windows 10 / 11  ·  Free & open source",font=font(32,0,"label"),fill=INK,anchor="mm")
            overlay(frame,tile,204,891)
        x,y,w,h = box
        screen, region = crop(source,camera,w,h,bottom)
        # A single real playing view, clipped to the closing frame.
        mask = rounded(w,h,56)
        area = frame[y:y+h, x:x+w]
        area[:] = (area*(1-mask)+screen*mask).astype(np.uint8)
        return frame, region, box
    if mode == "vertical":
        # Close on the legs, pull out continuously until the real border,
        # both ends of the jump and the ground fit on the same phone screen.
        limit = int(width*(source.shape[0]-bottom)/camera[2])
        fitted = min(height, limit)
        screen, region = crop(source,camera,width,fitted,bottom)
        if fitted == height:
            return screen,region,(0,0,width,height)
        y = round((height-fitted)*.448)
        frame = base(width,height)
        frame[y:y+fitted] = screen
        return frame,region,(0,y,width,fitted)
    frame,region = crop(source,camera,width,height,bottom)
    return frame,region,(0,0,width,height)


@lru_cache(6)
def rounded(w,h,r):
    mask = Image.new("L",(w*2,h*2))
    ImageDraw.Draw(mask).rounded_rectangle((0,0,w*2-1,h*2-1),r*2,fill=255)
    return np.asarray(mask.resize((w,h),Image.Resampling.LANCZOS),dtype=np.float32)[:, :, None]/255.


def original(base, name):
    if Path(name).name != name or not name.lower().endswith(".tpv"):
        raise ValueError("Supply local Windows take filenames only")
    return base / name


def render(plan, directory, target, stills=(), crf=15, master=False):
    fps, count = plan["fps"], plan["frames"]
    w,h = plan["width"],plan["height"]
    shots = plan["shots"]
    assert count == shots[-1]["end"] and shots[0]["start"] == 0 and fps in (15,20,24,25,30,50,60)
    assert all(s["start"] < s["end"] for s in shots)
    assert all(s["end"] == t["start"] for s,t in zip(shots, shots[1:]))
    assert all(0 <= n < count for n in stills)
    cv2.setNumThreads(2)
    dest = Path(target)
    if stills:
        dest.mkdir(parents=True,exist_ok=True)
        encoder = None
    else:
        dest.parent.mkdir(parents=True, exist_ok=True)
        codec = ["-c:v","libx264rgb","-crf","0","-preset","ultrafast"] if master else [
            "-vf","scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd",
            "-c:v","libx264","-pix_fmt","yuv420p","-preset","medium","-crf",str(crf),
            "-colorspace","bt709","-color_trc","bt709","-color_primaries","bt709",
            "-movflags","+faststart","-g",str(2*fps)]
        encoder = subprocess.Popen([ffmpeg(),"-hide_banner","-nostdin","-loglevel","error","-n",
            "-filter_threads","2","-f","rawvideo","-pixel_format","bgr24","-video_size",f"{w}x{h}",
            "-framerate",str(fps),"-i","-","-an","-map_metadata","-1",*codec,"-threads","4",str(dest)],
            stdin=subprocess.PIPE)
    edits = []
    previous = None
    stream = None
    try:
        for shot in shots:
            frames = range(shot["start"], shot["end"])
            if stills:
                frames = sorted(n for n in stills if n in frames)
                if not frames:
                    continue
            src = original(directory,shot["source"])
            if previous != src or shot_time(shot,frames[0],fps) < stream.last:
                stream = Footage(src)
                previous = src
            print(f'{src.name}: frames {frames[0]} to {frames[-1]}', flush=True)
            for n in frames:
                wanted = shot_time(shot,n,fps)
                seen, pixels = stream.get(wanted)
                picture,area,box = scene(pixels,shot,n,plan)
                for label in plan.get("captions", ()):
                    if label["start"] <= n < label["end"]:
                        caption(picture,label,plan["mode"])
                edits.append([n,src.name,round(wanted,3),seen,area,box])
                if stills:
                    out = dest/f"{n:05d}.png"
                    if not cv2.imwrite(str(out),picture):
                        raise IOError(out)
                else:
                    encoder.stdin.write(np.ascontiguousarray(picture))
    finally:
        if encoder:
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("Video encoder failed")
    if not stills:
        assert len(edits) == count
        index = {"fps": fps, "fields": ["frame", "source", "requested_ms", "sample_ms", "source_xywh", "view_xywh"],
                 "edit": edits}
        dest.with_suffix(".frames.json").write_text(json.dumps(index),encoding="utf8")


def mux(video, wave, target):
    subprocess.run([ffmpeg(),"-nostdin","-hide_banner","-loglevel","error","-n","-i",str(video),"-i",str(wave),
                    "-map","0:v:0","-map","1:a:0","-map_metadata","-1","-c:v","copy","-c:a","aac",
                    "-ar","48000","-b:a","224k","-movflags","+faststart",str(target)],check=True)


def make_gif(master, dest):
    # Use a global palette and screen-anchored dithering for stable idle pixels.
    subprocess.run([ffmpeg(),"-nostdin","-hide_banner","-loglevel","error","-n",
                    "-filter_complex_threads","2","-i",str(master),"-filter_complex",
                    "[0:v]split[x][y];[x]palettegen=max_colors=256:stats_mode=full[p];"
                    "[y][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
                    "-loop","0","-an",str(dest)],check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan",type=Path)
    parser.add_argument("sources",type=Path)
    parser.add_argument("dest",type=Path)
    parser.add_argument("--stills",type=int,nargs="+",default=())
    parser.add_argument("--crf",type=int,default=15)
    parser.add_argument("--master",action="store_true",help="Create a lossless RGB MKV intermediate")
    parser.add_argument("--wave",type=Path,help="Mix a prepared stereo WAV into a second H.264 file")
    args = parser.parse_args()
    plan = json.loads(args.plan.read_text("utf8"))
    path = args.dest
    if not args.stills:
        if path.suffix == ".gif":
            path = path.with_suffix(".mkv")
            args.master = True
        elif args.wave:
            path = path.with_name(path.stem+"-silent.mp4")
    render(plan,args.sources,path,args.stills,args.crf,args.master)
    if not args.stills:
        if args.dest.suffix == ".gif":
            make_gif(path,args.dest)
        elif args.wave:
            mux(path,args.wave,args.dest)
