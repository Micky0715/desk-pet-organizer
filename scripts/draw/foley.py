"""Original TidyPet Foley at 48 kHz. No samples, speech, score or network."""
import argparse
import json
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, gaussian_filter1d
from scipy.signal import butter, sosfilt
from decode import ffmpeg

SR = 48000
EFFECTS = {
    "pencil": ("paper", .42), "click": ("paper", .104),
    "wake": ("motion", .175), "spring": ("motion", .233),
    "jump": ("motion", .179), "air": ("motion", .44),
    "land": ("motion", .235), "rebound": ("motion", .126),
    "curious": ("reaction", .27), "step": ("motion", .116),
    "effort": ("work", .38), "file": ("work", .296),
    "glint": ("reaction", .28), "brand": ("reaction", .515),
    "wheel": ("work", .48), "paper": ("paper", .182)
}


def one(name, variant=0, duration=None):
    """Analytic pressure, friction, soft impacts and short resonances."""
    length = duration or EFFECTS[name][1]
    rng = np.random.default_rng(9046 + 100 * list(EFFECTS).index(name) + variant)
    t = np.arange(round(SR * length)) / SR
    u = t / length
    vary = (1., 1.09, .915, 1.18, .86)[variant % 5]

    def noise(lo, hi):
        sos = butter(2, (lo, hi), btype="bandpass", output="sos", fs=SR)
        data = sosfilt(sos, rng.normal(size=len(t)))
        return data / (data.std()+1e-9)

    def curve(points):
        return np.interp(u, *zip(*points))

    def ring(frequency, overtone=.05):
        hz = np.broadcast_to(frequency, t.shape) * vary
        phase = np.cumsum(hz)*(2*np.pi/SR)
        return np.sin(phase)+overtone*np.sin(2.025*phase+.42)

    def env(attack, decay, when=0):
        x = np.maximum(0, t-when)
        return -np.expm1(-x/attack)*np.exp(-x/decay)

    if name == "pencil":
        # Pressure along one stroke with a little extra drag around corners.
        grain = np.interp(u, np.linspace(0, 1, 56), rng.uniform(.57, 1.18, 56))
        pressure = curve([(0, .01), (.115, .72), (.44, .36), (.62, .08),
                          (.73, .88), (.81, .74), (.95, .16), (1, .01)])
        # The nib slows at the bend of the leg, turns, then lifts away.
        rub = .3*noise(250, 750) + .14*noise(1320, 2800) + .025*noise(4900, 6950)
        x = (rub*grain + .125*ring(480+30*np.sin(10*u)))*pressure
        x += env(.001, .024)*(.61*ring(271)+.39*noise(270, 680))
        x += .21*env(.002, .016, length*.68)*noise(690, 1220)
    elif name == "click":
        x = (noise(960, 5000)*.65+ring(1700)*.65+ring(740))*env(.0004, .008)
        x += (ring(525)+noise(820, 4380)*.41)*env(.0007, .012, .052)*.85
    elif name == "wake":
        x = (ring(485+437*np.sqrt(u))+.24*ring(1155+177*u))*env(.009, .054)
    elif name == "spring":
        x = ring(535-377*u+40*np.sin(7*np.pi*u)*(1-u), .13)*np.sin(np.pi*u)**.63
        x += (.085*noise(240, 780)+.1*ring(135-33*u))*np.sin(np.pi*u)
    elif name == "jump":
        f = curve([(0, 255), (.23, 749), (.39, 877), (1, 1110)])
        x = (ring(f, .15)+.36*ring(f*.486)+.083*noise(360, 1030))*env(.006, .045)
    elif name == "air":
        x = (.67*noise(225, 862)+.095*noise(1230, 2370))*np.sin(np.pi*u)**2.25
    elif name == "land":
        x = (ring(98+165*np.exp(-t*32), .22)+.28*noise(70, 390))*env(.0028, .058)
        x += .23*noise(400, 1800)*env(.003, .024) + ring(156)*env(.009, .04, .026)*.32
    elif name == "rebound":
        x = (ring(580-301*np.exp(-t*45), .17)+.13*noise(350, 1270))*env(.004, .033)
    elif name == "curious":
        f = curve([(0, 676), (.23, 563), (.56, 744), (.82, 1056), (1, 1021)])
        x = ring(f, .108)*np.sin(np.pi*u)**1.35
    elif name == "step":
        x = (ring(204+165*np.exp(-t*57), .06)+.31*noise(225, 780))*env(.0026, .018)
        x += .13*noise(350, 980)*env(.003, .016, .021)
    elif name == "effort":
        f = curve([(0, 171), (.46, 360), (.59, 304), (.82, 459), (1, 242)])
        x = ring(f+9*np.sin(93*t), .22)*np.sin(np.pi*u)**.85
        x += noise(280, 940)*.26*env(.037, .094) + .1*noise(670, 1770)*np.sin(np.pi*u)
    elif name == "file":
        x = (ring(247+210*np.exp(-44*t))+.32*noise(310, 1600))*env(.0015, .038)
        x += (.62*ring(1060-90*u)+.18*ring(2197))*env(.004, .064, .049)
        x += noise(1650, 3900)*env(.003, .022, .013)*.13
    elif name == "wheel":
        rumble = .26*noise(154, 339)+.058*noise(500, 1500)
        x = rumble*(.74+.14*np.sin(t*59)+.12*np.sin(t*124))*np.sin(np.pi*u)**1.1
        x += .125*ring(530+69*np.sin(t*27))*np.sin(np.pi*u)**1.2
        for when in (.082, .226, .398):
            x += .18*ring(225)*env(.002, .019, when)
    elif name == "paper":
        fold = .52*noise(380, 1230) + .25*noise(1680, 2950)
        x = fold*(.25*env(.016, .033)+.37*env(.009, .024, .072))
        x += .11*ring(381-90*u)*env(.003, .023, .063)
    elif name == "glint":
        x = (ring(1252+500*u)+.42*ring(2014+233*u))*env(.008, .073)
    elif name == "brand":
        x = ring(470+331*(1-np.exp(-25*t)), .14)*env(.009, .087)
        x += .37*(ring(1260+105*u)+.58*ring(1973))*env(.009, .11, .086)
        x += .235*noise(870, 1940)*env(.01, .037)
    else:
        raise ValueError(name)
    x = sosfilt(butter(2, 58, fs=SR, btype="highpass", output="sos"), x)
    x *= np.sin(np.minimum(1, t/.0012)*np.pi/2)**2
    x *= np.sin(np.minimum(1, (length-t)/min(.034, length*.29))*np.pi/2)**2
    x[0] = x[-1] = 0
    # Reference RMS. Transient sounds keep their natural crest factor.
    return x * min(.84/max(abs(x)), .19/np.sqrt(np.mean(x*x)))


def meter(path):
    command = [ffmpeg(), "-nostdin", "-hide_banner", "-i", str(path), "-vn",
               "-af", "loudnorm=I=-15:TP=-1.5:LRA=8:print_format=json", "-f", "null", "-"]
    log = subprocess.run(command, capture_output=True, check=True).stderr.decode("utf8", "replace")
    stats = json.loads(re.findall(r'\{\s*"input_i"[^}]*\}', log)[-1])
    return {k: float(stats["input_"+k]) for k in ("i", "tp", "lra")}


def write_wav(file, data):
    if np.max(np.abs(data)) >= 1 or not np.isfinite(data).all():
        raise ValueError(f"Invalid or clipped {file}")
    wavfile.write(str(file), SR, data.astype(np.float32))


def mix(project, dest, save_fx=True):
    dest.mkdir(parents=True, exist_ok=True)
    plan = json.loads(project.read_text("utf8"))
    rate, count = plan["fps"], plan["frames"]
    assert SR % rate == 0
    groups = dict.fromkeys(group for group, _ in EFFECTS.values())
    channels = {group: np.zeros((count*SR//rate, 2)) for group in groups}
    if save_fx:
        fx = dest/"effects"
        fx.mkdir(exist_ok=True)
        for name in EFFECTS:
            write_wav(fx/(name+".wav"), one(name))
    for cue in plan["cues"]:
        index = int(cue["frame"])
        assert index == cue["frame"] and 0 <= index < count
        start = index * (SR//rate)
        end = int(cue.get("end", 0))
        name = cue["name"]
        duration = (end-index)/rate if end else None
        if duration is not None and not .03 <= duration <= 5:
            raise ValueError(cue)
        sample = one(name, cue.get("variant", 0), duration)
        pan = np.clip(cue.get("pan", 0), -.65, .65)
        angle = np.pi/4*(1+pan)
        stereo = np.column_stack([sample*np.cos(angle), sample*np.sin(angle)])
        target = channels[EFFECTS[name][0]][start:start+len(sample)]
        if len(target) < len(sample):
            raise ValueError(f"Insufficient tail for {cue}")
        target += stereo*10**(cue.get("db", -6)/20)
    dry = sum(channels.values())
    # One linked stereo envelope preserves pan. Keep individual unmastered
    # groups at a common gain so they can be rebalanced in an editor.
    stem_gain = min(1, .91/np.max(np.abs(dry)), *(.91/max(.001, np.max(np.abs(a))) for a in channels.values()))
    for name, data in channels.items():
        write_wav(dest/(name+".wav"), data*stem_gain)
    peak = maximum_filter1d(np.max(np.abs(dry), axis=1), 1161)
    # Smooth a look-ahead envelope on a decimated clock, using the same
    # gain for both channels. Measure actual loudness including quiet pauses.
    master = dest/"mix.wav"
    gain = 1.
    for _ in range(9):
        ceiling = .72
        reduction = np.minimum(1, ceiling/(1e-9+gain*peak[::48]))
        controls = gaussian_filter1d(reduction, 3.)
        scale = np.interp(np.arange(len(peak)), np.arange(len(controls))*48, controls)
        signal = dry * (gain*scale[:, None])
        write_wav(master, signal)
        stats = meter(master)
        if abs(stats["i"] + 15.15) < .14 and stats["tp"] < -1.5:
            break
        gain *= 10**((-15.15-stats["i"])/20)
    if not -15.6 <= stats["i"] <= -14.6 or stats["tp"] > -1.5:
        raise ValueError(stats)
    report = {"sampleRate": SR, "samples": len(dry), "events": len(plan["cues"]),
              "stem_gain": stem_gain, "master_gain": gain, **stats}
    (dest/"loudness.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    print(master.name, report)
    return master


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path)
    parser.add_argument("dest", type=Path)
    options = parser.parse_args()
    mix(options.project, options.dest)
