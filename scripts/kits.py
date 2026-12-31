# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy", "soundfile", "librosa", "numba>=0.61", "pedalboard"]
# ///
"""Puts bands together from the loops in .cache/packs and writes them to .cache/kits.

A kit is everything one track needs: drums, bass, tune, answer, bed, all in one key and one
tempo, cut to whole bars, under Strudel sound names like `ebm3_bass`. The tune is picked first
and stays as it was recorded (hard kicks may move it a little). Everybody else moves to its key, and of several candidates the
one that rubs least against the tune gets the job.

    uv run scripts/packs.py && uv run scripts/kits.py [genre ...]
"""
import json
import random
import re
import sys
import warnings
from functools import lru_cache
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from pedalboard import time_stretch

warnings.filterwarnings("ignore")
ROOT = Path(__file__).parent.parent
PACKS, HARD, OUT = ROOT / ".cache/packs", ROOT / ".cache/hardstyle", ROOT / ".cache/kits"
RATE = 44100
NAMES = "c db d eb e f gb g ab a bb b".split()
SHARP = {"c#": "db", "d#": "eb", "f#": "gb", "g#": "ab", "a#": "bb"}

# Loudness of a part in dB, the engine's engineer does the rest.
LEVEL = {"kick": -12, "kick2": -12, "bass": -15, "bass2": -15, "hook": -16, "hook2": -16, "riff": -18, "soft": -18, "chords": -20, "hats": -21, "ride": -21, "perc": -18, "roll": -18}

# How a style is cast: for every part the files that may play it. First the tune ("hook").
CASTS = [
    # ---- EBM: two basses, a cold voice, no chords
    dict(genre="ebm", style="body music", n=3, bpm=(120, 128), parts=dict(
        bass=r"EBM/1(24|30)bpm/EBM_(PulsedBass|SoreBass|ExortBass)", hook=r"EBM/1(24|30)bpm/EBM_(BadVoice|SawNoiser)", bass2=r"EBM/1(24|30)bpm/EBM_(FlightBass|EfEmBass|SoreBass)",
        hook2=r"EBM/1(24|30)bpm/EBM_(CarrionLead|BadVoice)", riff=r"EBM/1(24|30)bpm/EBM_(CasiOperator|HeimArp|ClaySyn|OperArp)",
        kick=r"EBM/1(24|30)bpm/EBM_Beat", kick2=r"EBM/1(24|30)bpm/EBM_Beat", perc=r"EBM/1(24|30)bpm/EBM_Perc", hats=r"EBM/1(24|30)bpm/EBM_Perc", chords=r"EBM/1(24|30)bpm/EBM_Glass")),
    dict(genre="ebm", style="command control", n=2, bpm=(110, 116), parts=dict(
        bass=r"EBM/110bpm/EBM_\w+Bass", hook=r"EBM/110bpm/EBM_(BadVoice|CarrionLead|SawNoiser)", bass2=r"EBM/110bpm/EBM_\w+Bass", hook2=r"EBM/110bpm/EBM_(BadVoice|CarrionLead|SawNoiser)",
        riff=r"EBM/110bpm/EBM_(CasiOperator|HeimArp|ClaySyn|OperArp)", kick=r"EBM/110bpm/EBM_Beat", kick2=r"EBM/110bpm/EBM_Beat", perc=r"EBM/110bpm/EBM_Perc", hats=r"EBM/110bpm/EBM_Perc", chords=r"EBM/110bpm/EBM_Glass")),
    dict(genre="ebm", style="old school", n=3, bpm=(138, 146), parts=dict(
        bass=r"EBM/150bpm/EBM_\w+Bass", hook=r"EBM/150bpm/EBM_(BadVoice|CarrionLead|SawNoiser)", bass2=r"EBM/150bpm/EBM_\w+Bass", hook2=r"EBM/150bpm/EBM_(BadVoice|CarrionLead|SawNoiser)",
        riff=r"EBM/150bpm/EBM_(CasiOperator|HeimArp|ClaySyn|OperArp)", kick=r"EBM/150bpm/EBM_Beat", kick2=r"EBM/150bpm/EBM_Beat", perc=r"EBM/150bpm/EBM_Perc", hats=r"EBM/150bpm/EBM_Perc", chords=r"EBM/150bpm/EBM_Glass")),
    # ---- techno
    *[dict(genre="techno", style=style, n=n, bpm=bpm, parts=dict(
        hook=rf"techno-1\d\dbpm/Synths", bass=r"techno-1\d\dbpm/Bassline", hook2=r"techno-1\d\dbpm/Synths", riff=riff, bass2=low, kick=kick, kick2=kick,
        hats=r"warehouse-techno/12[78]bpm/WT_(Hat|Cymbal)Loop", ride=r"warehouse-techno/12[78]bpm/WT_(Hat|Cymbal)Loop", perc=r"warehouse-techno/12[78]bpm/WT_(HiPerc|LoPerc|Clap)Loop", chords=r"warehouse-techno/12[78]bpm/WT_FXLoop"))
      for style, n, bpm, riff, low, kick in [
        ("peak time", 4, (132, 138), r"techno-1\d\dbpm/Synths", r"techno-bass/13[04]bpm.*Arp", r"techno-1(30|32)bpm/Beats"),
        ("hypnotic", 4, (128, 133), r"techno-bass/1(28|30)bpm.*StatArp", r"techno-1\d\dbpm/Bassline", r"techno-bass/1(28|30|34)bpm.*KickLoop"),
      ]],
    # ---- acid
    *[dict(genre="acid", style=style, n=4, bpm=bpm, parts=dict(
        hook=r"303-style-acid/High Arps/.*HiTeeb", bass=r"303-style-acid/Basslines/", bass2=r"303-style-acid/Basslines FX/", hook2=r"303-style-acid/High Arps/.*HiTeeb", riff=r"techno-1\d\dbpm/Synths",
        kick=kick, kick2=kick, hats=r"warehouse-techno/12[78]bpm/WT_HatLoop", ride=r"warehouse-techno/12[78]bpm/WT_CymbalLoop", perc=r"warehouse-techno/12[78]bpm/WT_(Clap|HiPerc)Loop"))
      for style, bpm, kick in [("acid house", (125, 128), r"techno-125bpm/Beats A/"), ("acid techno", (134, 142), r"techno-132bpm/Beats")]],
    # ---- hardstyle: the kick is played as notes by the engine
    dict(genre="hardstyle", style="euphoric", n=8, bpm=(150, 154), parts=dict(
        hook=r"trance/Leads/", hook2=r"trance/Leads/", soft=r"trance/Trance Piano/", chords=r"trance/Pads/", riff=r"future-rave/150bpm/FR_(MoHoov|JupeRaver|Roughas|Dredd|Synco)",
        hats=r"trance-essentials/Beats/1[678]", ride=r"trance-basics/Beats/\d+[ab]\(140", roll=r"trance-basics/Rolls/\d+\(140")),
    dict(genre="hardstyle", style="psy", n=3, bpm=(150, 154), parts=dict(
        hook=r"trance-essentials/(SH101|TB303)", hook2=r"trance-essentials/SH101", bass=r"trance/Basslines/", riff=r"trance-essentials/(SH101|TB303|Synth)", soft=r"trance/Trance Piano/|trance/Leads/", chords=r"trance/Pads/",
        hats=r"trance-essentials/Beats/1[678]", ride=r"trance-basics/Beats/\d+[ab]\(140", roll=r"trance-basics/Rolls/\d+\(140")),
    dict(genre="hardstyle", style="raw", n=4, bpm=(155, 160), parts=dict(
        hook=r"future-rave/1[56]0bpm/FR_(MoHoov|JupeRaver|Roughas|Dredd|RaveSquirrel|Digga)", hook2=r"future-rave/1[56]0bpm/FR_(Synco|Geow|Wavee|ZBee|Cheeka)", riff=r"future-rave/1[56]0bpm/FR_(Minee|Boingo|Arpune|Digga)",
        soft=r"trance/Leads/", chords=r"trance/Pads/", hats=r"trance-essentials/Beats/1[678]", ride=r"trance-essentials/Beats/1[678]", roll=r"trance-basics/Rolls/\d+\(140")),
    dict(genre="hardstyle", style="reverse", n=3, bpm=(148, 152), parts=dict(
        hook=r"rave/Loops/(Hoover|Synth)\d+_?\(14[05]", hook2=r"old-school-euphoria/140bpm|future-rave/150bpm/FR_JupeRaver", riff=r"future-rave/150bpm/FR_(MoHoov|Arpune|Boingo)", soft=r"trance/Trance Piano/", chords=r"trance/Pads/",
        hats=r"trance-essentials/Beats/1[678]", ride=r"trance-basics/Beats/\d+[ab]\(140", roll=r"trance-basics/Rolls/\d+\(140")),
    # ---- hardtechno
    dict(genre="hardtechno", style="hard rave", n=7, bpm=(148, 154), parts=dict(
        hook=r"future-rave/150bpm/FR_|trance/Leads/", hook2=r"future-rave/150bpm/FR_(MoHoov|JupeRaver|RaveSquirrel|Synco)", riff=r"future-rave/150bpm/FR_(Arpune|Boingo|Minee)", soft=r"old-school-euphoria/140bpm|trance/Leads/", chords=r"trance/Pads/",
        bass=r"EBM/150bpm/EBM_\w+Bass|trance/Basslines/", hats=r"warehouse-techno/128bpm/WT_(Hat|Cymbal)Loop", ride=r"trance-essentials/Beats/1[678]", perc=r"EBM/150bpm/EBM_Perc", roll=r"trance-basics/Rolls/\d+\(140")),
    dict(genre="hardtechno", style="schranz", n=4, bpm=(150, 156), parts=dict(
        hook=r"industrial/Kit03.*LeadK|future-rave/150bpm/FR_(Roughas|Dredd|Digga|Geow)", hook2=r"future-rave/150bpm/FR_(Wavee|ZBee|Cheeka)", riff=r"EBM/150bpm/EBM_(HeimArp|OperArp|ClaySyn)", bass=r"industrial/Kit03.*BassK|EBM/150bpm/EBM_(Sore|Exort)Bass", bass2=r"EBM/150bpm/EBM_\w+Bass",
        chords=r"industrial/Kit03.*PadK", hats=r"warehouse-techno/128bpm/WT_(Hat|Cymbal)Loop", ride=r"warehouse-techno/128bpm/WT_CymbalLoop", perc=r"industrial/Kit03.*BeatK")),
    # ---- gabber
    dict(genre="gabber", style="early rave", n=5, bpm=(168, 176), parts=dict(
        hook=r"rave/Loops/(Hoover|Synth|Piano)\d+_?\(14[05]|rave-loops", hook2=r"future-rave/160bpm/FR_(MoHoov|JupeRaver|RaveSquirrel|Synco)", riff=r"instant-hooks/Synths/170bpm", soft=r"trance/Trance Piano/", chords=r"trance/Pads/",
        hats=r"distorted-drum-loops/170bpm", ride=r"distorted-drum-loops/170bpm", roll=r"trance-basics/Rolls/\d+\(140")),
    dict(genre="gabber", style="terror", n=3, bpm=(180, 188), parts=dict(
        hook=r"future-rave/160bpm/FR_(Roughas|Dredd|Digga|Geow)", hook2=r"industrial-metal/160bpm.*(Scread|Wail|CruelT)", riff=r"industrial-metal/160bpm.*(Scread|Wail|CruelT|SampGuit)", soft=r"future-rave/160bpm/FR_EeePad", chords=r"future-rave/160bpm/FR_EeePad",
        hats=r"distorted-drum-loops/170bpm", ride=r"distorted-drum-loops/170bpm", roll=r"trance-basics/Rolls/\d+\(140")),
    # ---- chiptune
    *[dict(genre="chiptune", style=style, n=4, bpm=bpm, parts=dict(
        hook=rf"retro-video-game/Loops/{loops}", hook2=rf"retro-video-game/Loops/{loops}", riff=rf"retro-video-game/Loops/{loops}", bass=rf"retro-video-game/Loops/{loops}", soft=rf"retro-video-game/Loops/{loops}",
        kick=beats, kick2=beats, hats=beats, chords=r"8-bit-bonanza/FM Arp"))
      for style, bpm, loops, beats in [("platformer", (120, 126), r"Gameboy_Loops/.*\(120", r"retro-video-game/Beats/GameBoy/.*\(120"), ("boss fight", (130, 142), r"8Bit_Style_Loops/.*\(130", r"retro-video-game/Beats/8Bit_Style/.*\(130")]],
]

# Kits recorded in several keys: the band walks through the chords together.
# (genre, style, folder, tempo or None for the original, {part: files})
WALKS = [
    ("industrial", "rhythmic noise", "industrial/Kit02 140bpm", None, dict(hook="LeadK02", bass="BassK02", riff="GuitarK02", chords="PadK02", kick="BeatAK02", kick2="BeatBK02")),
    ("industrial", "rhythmic noise", "industrial/Kit01 120bpm", None, dict(hook="LeadK01", bass="BassK01", riff="ArpK01", soft="ArpK01", chords="GuitarK01", kick="BeatAK01", kick2="BeatBK01", perc="NoisePercK01")),
    ("industrial", "rhythmic noise", "industrial/Kit03 150bpm", 146, dict(hook="LeadK03", bass="BassK03", riff="OrganiteK03", chords="PadK03", kick="BeatK03", kick2="BeatK03")),
    ("industrial", "industrial rock", "industrial/Kit05 90bpm", 98, dict(hook="HiSynth", bass="Bass", riff="Rhythm", soft="Arpeggiator", chords="Lead", kick="Beats", kick2="Beats")),
    ("industrial", "industrial rock", "industrial-metal/100bpm", 104, dict(hook="StyloWreckA", hook2="StyloWreckB", bass="BoxaBass", bass2="NecroBass", riff="PolyStack", chords="PainPad", kick="BeatC100", kick2="BeatC100")),
    ("industrial", "rhythmic noise", "industrial-metal/140bpm", None, dict(hook="Piercer", bass="MorgBass", bass2="PegBass", chords="CombChoir", soft="AmpPad", kick="BeatA140", kick2="BeatAfx140")),
    ("industrial", "industrial rock", "industrial-metal/160bpm", 156, dict(hook="Scread", hook2="Wail", bass="KnakBass", bass2="DamnBass", riff="SampGuit", chords="CruelT", kick="BeatB160", kick2="BeatBfx160")),
    ("electropop", "synthpop", "eighties/Kit01 125bpm", None, dict(hook="Piano", bass="Bass", riff="Guitar", chords="Strings", kick="Beats", kick2="Beats")),
    ("electropop", "synthpop", "eighties/Kit02 117bpm", None, dict(hook="Synth Lead", bass="Bass", riff="Electric Piano", soft="Electric Piano", chords="Pad", kick="Beats", kick2="Beats", perc="Percussion")),
    ("electropop", "synthpop", "eighties/Kit03 120bpm", None, dict(hook="Lead Synth", bass="Bass", riff="Electric Piano", soft="Electric Piano", chords="Pad", kick="Beats", kick2="Beats", perc="Perc/")),
    ("electropop", "synthpop", "eighties/Kit05 126bpm", None, dict(hook="Lead Synth", bass="Bass", riff="Clavy", soft="Clavy", chords="Pad Synth", kick="Beats", kick2="Beats")),
    ("electropop", "electroclash", "hi-nrg/Kit1 132bpm", 128, dict(hook="Arp A", bass="Bass", riff="Arp B", soft="Arp B", kick="Drums132", kick2="DrumsFXB")),
    ("electropop", "electroclash", "hi-nrg/Kit2 130bpm", None, dict(hook="Lead", bass="Bass", riff="Arpeggiator", soft="Arpeggiator", chords="Hard Pad", kick="Drums130", kick2="DrumsFXB")),
    ("electropop", "electroclash", "hi-nrg/Kit3 125bpm", None, dict(hook="ZeLead", bass="Bass", riff="TinySyn", soft="TinySyn", chords="SawPad", kick="Drums125", kick2="DrumsFXb")),
    ("electropop", "electroclash", "hi-nrg/Kit4 130bpm", None, dict(hook="Mini Lead", bass="Ob Bass", bass2="SH Bass", riff="Arpeggiator", soft="Arpeggiator", chords="String Machine", kick="Drums130", kick2="DrumsFXb")),
    ("electropop", "synthpop", "italodisco/ItaloDisco_LK 03 125bpm", None, dict(hook="LeadE", bass="BassE", riff="PoppyE", soft="PoppyE", chords="PadE", kick="BeatE", kick2="BeatE", perc="PercE")),
    ("electropop", "synthpop", "italodisco/ItaloDisco_LK 03 125bpm", 122, dict(hook="SyncLeadF", bass="BassF", riff="ArpF", soft="ArpF", chords="PadF", kick="BeatF", kick2="BeatF", perc="PercF")),
    ("electropop", "synthpop", "80s-heat/120bpm", None, dict(hook="CopMono", bass="OB-Bass", riff="TeleHero", soft="TeleHero", chords="VictorPad", kick="GateDrums", kick2="Eighties08", perc="MiliSnare")),
    ("electropop", "synthpop", "80s-heat/130bpm", 126, dict(hook="80sOrch", bass="OB-Bass", riff="CopMono", chords="VictorPad", kick="Eighties08", kick2="GateDrums", perc="MiliSnare")),
]

# Finished songs in stems: everybody already knows everybody. {part: file}
SONGS = [
    ("electropop", "synthpop", "robotic-synthpop/Mini_Kits/Retro_Machine(125BPM)", 125, dict(hook="Stylophone_riff", bass="Bass", riff="Retro", soft="Juno_Bell", chords="Machine", kick="Drums")),
    ("ebm", "sequencer punk", "robotic-synthpop/Mini_Kits/Robot_Freq(135BPM)", 135, dict(hook="Flutter_Lead", bass="CS_Bass", riff="Juno_Chunk", soft="101_Ditrz", hook2="Robot", chords="Frq", kick="Drums")),
    ("electropop", "electroclash", "bboy-electro/Construction Kits/03(115BPM)", 118, dict(hook="Arp01", hook2="Vocoder", bass="Bass", riff="Arp02", soft="Arp02", chords="Analogue_Strings", kick="Drums(Full)", kick2="Drums(No_Blast)")),
    ("electropop", "electroclash", "bboy-electro/Construction Kits/05(122BPM)", 122, dict(hook="Arp", bass="Bass", riff="Hit", chords="Analog_Strings", soft="Warm_Pad", kick="Beat")),
    ("hardtechno", "hard rave", "rave/Construction_Kits/02(140BPM)", 150, dict(hook="Lead_Synth", bass="Bass", riff="Twang_Synth", chords="Sweep", hats="Drums(JustLoop)", soft="VoxFX")),
    ("gabber", "early rave", "rave/Construction_Kits/03(135BPM)", 166, dict(hook="Rave_Piano", riff="Eko_Synth", hook2="TeeBee", soft="Eko_Synth", hats="Drums(No_crowd)", chords="Vox")),
    ("techno", "peak time", "rave/Construction_Kits/01(127BPM)", 132, dict(hook="Lead_Synth", hook2="Dist_synth", bass="Bass", riff="Acid_synth", soft="Acid_synth", chords="Slammer", kick="Drums(Full)", kick2="Drums(noLoop)", hats="Drums(JustLoop)")),
    ("techno", "hypnotic", "berlin-beat/Kit01(125BPM)", 128, dict(hook="SynthArp", bass="_Bass", chords="SynthPad", kick="Beat_Full", hats="NoKick")),
    ("techno", "hypnotic", "berlin-beat/Kit03(125BPM)", 128, dict(hook="Metal_Bellz", bass="GlitchyBass", riff="Ditz", chords="Atmos_pad", kick="Beat_Full", hats="NoKick")),
    ("techno", "hypnotic", "berlin-beat/Kit04(125BPM)", 129, dict(hook="_Arp", bass="_Bass", riff="Chunks", kick="Beat_Full", hats="NoKick")),
    ("techno", "hypnotic", "berlin-beat/Kit07(125BPM)", 128, dict(hook="Synth_Tin", bass="_Bass", riff="Ticker", chords="Chords", kick="BeatFull", kick2="NoLoop", hats="NoKick")),
    ("techno", "peak time", "dutch-house/Kit_02(128BPM)", 132, dict(hook="Lead", bass="_Bass", riff="DutchClanger", kick="Beat_Full", hats="NoKick", perc="TwangDrumFX")),
    ("techno", "peak time", "dutch-house/Kit_05(130BPM)", 133, dict(hook="Ripper", bass="2NoteBass", riff="SynthStab", kick="Beat_Full", hats="NoKIck", perc="PercFXLoop")),
    ("techno", "peak time", "dutch-house/Kit_08(128BPM)", 132, dict(hook="AggroSynth", bass="_Bass", riff="VirusBurblez", soft="Wooh", kick="Beat_Full", hats="NoKick")),
    ("techno", "peak time", "dutch-house/Kit_09(128BPM)", 132, dict(hook="High_Arp", bass="Bass_Arp", riff="Ditz", chords="SynthFX", kick="Beat_Full", hats="NoKick")),
]
# Songs of the electronic pop pack: part 3 is the drums, 4 the song without kick, 5 to 11 the stems.
POP = {"Hotter Than You": 130, "Brown Hoops": 130, "I Need You": 130, "Man Style": 130, "Memphis Boys": 125, "Men & Women": 130, "Noon Dance": 130, "Ocean's X": 124, "Free Love": 123, "Everybody Knows": 120, "Little Man": 116, "Let It Be": 112}


# ---- files

ALL = sorted(p for p in PACKS.rglob("*") if p.suffix.lower() in (".wav", ".aif"))
REL = {p: p.relative_to(PACKS).as_posix() for p in ALL}


def tempo_of(path: Path, seconds: float) -> float:
    m = re.search(r"(\d{2,3})[ _]?bpm", REL[path], re.I)
    if m:
        return float(m[1])
    if REL[path].startswith("trance/"):
        return 140
    song = path.stem.rsplit(" - ", 1)[0]
    if song in POP:
        return POP[song]
    # No tempo in the name: whole bars at a plausible speed.
    return next((b * 240 / seconds for b in (1, 2, 4, 8, 16, 32) if 122 <= b * 240 / seconds <= 145), 0)


def key_of(path: Path) -> int | None:
    m = re.search(r"(?:in |\d{2,3}\]?[_-]?)([A-G](?:#|b)?)m?\d?(?:-\d+|\d\d)?$", path.stem)
    if not m:
        return None
    name = m[1].lower()
    return NAMES.index(SHARP.get(name, name))


@lru_cache(maxsize=400)
def load(path: Path) -> np.ndarray:
    y, rate = sf.read(path, always_2d=True, dtype="float32")
    y = y.T if y.shape[1] == 2 else np.repeat(y.T, 2, axis=0)[:2]
    return y if rate == RATE else librosa.resample(y, orig_sr=rate, target_sr=RATE)


@lru_cache(maxsize=None)
def bars_of(path: Path) -> int:
    """Whole bars, or 0 if the loop does not fit its tempo."""
    info = sf.info(path)
    seconds = info.frames / info.samplerate
    bars = seconds * tempo_of(path, seconds) / 240
    whole = next((w for w in (1, 2, 4, 8, 16) if abs(bars - w) < 0.06), 0)
    if whole or bars < 1:
        return whole
    down = 2 ** int(np.log2(bars))
    if REL[path].startswith(("dutch-house", "berlin-beat")):
        return min(down * 2, 16)
    # Half as long again is a loop with its last note ringing out.
    return down if bars / down <= 1.51 else 0


@lru_cache(maxsize=400)
def loop(path: Path) -> np.ndarray:
    """The audio at its own tempo and exactly as long as its bars. What rings on lands on the start."""
    y = load(path)
    n = round(bars_of(path) * 240 / tempo_of(path, y.shape[1] / RATE) * RATE)
    out = np.zeros((2, n), np.float32)
    m = min(n, y.shape[1])
    out[:, :m] = y[:, :m]
    tail = y[:, n : 2 * n]
    if tail.shape[1] > RATE // 10:
        out[:, : tail.shape[1]] += tail
    return out


@lru_cache(maxsize=None)
def harmony(path: Path) -> np.ndarray:
    """Which notes sound, per half bar."""
    y = librosa.resample(loop(path).mean(0), orig_sr=RATE, target_sr=22050)
    slots = max(1, bars_of(path)) * 2
    chroma = librosa.feature.chroma_cqt(y=y, sr=22050)
    cut = np.linspace(0, chroma.shape[1], slots + 1).astype(int)
    out = np.stack([chroma[:, a:max(b, a + 1)].mean(1) for a, b in zip(cut, cut[1:])])
    out = np.clip(out - np.median(out, axis=1, keepdims=True), 0, None)
    return out / (out.sum(1, keepdims=True) + 1e-9)


RUB = np.array([0, 1, 0.3, 0, 0, 0, 0.6, 0, 0, 0, 0.3, 1])


def friction(a: Path, b: Path, shift: int) -> float:
    """How much two loops rub against each other if b moves by that many semitones."""
    x, y = harmony(a), np.roll(harmony(b), shift, axis=1)
    n = max(len(x), len(y))
    x, y = np.tile(x, (n // len(x), 1)), np.tile(y, (n // len(y), 1))
    n = min(len(x), len(y))
    table = RUB[(np.arange(12)[:, None] - np.arange(12)[None]) % 12]
    return float(np.einsum("ti,ij,tj->t", x[:n], table, y[:n]).mean())


@lru_cache(maxsize=None)
def floor(path: Path) -> float:
    """Whether a beat has a kick, and how much of it falls on the quarters."""
    y = loop(path).mean(0)
    low = librosa.effects.preemphasis(y, coef=-0.98)
    env = np.abs(low)
    step = len(env) / (bars_of(path) * 16)
    e = np.array([env[int(i * step) : int(i * step + step * 0.6)].mean() for i in range(bars_of(path) * 16)])
    return float(e[::4].mean() / (e.mean() + 1e-9))


def find(pattern: str) -> list[Path]:
    return [p for p in ALL if re.search(pattern, REL[p]) and "ultisample" not in REL[p] and bars_of(p)]


# ---- rendering


def render(path: Path, bpm: float, shift: int = 0) -> np.ndarray:
    """Cut to whole bars at that tempo. The pitch only changes by the shift."""
    y, bars = loop(path), bars_of(path)
    n = round(bars * 240 / bpm * RATE)
    stretch = y.shape[1] / n
    if abs(stretch - 1) > 0.0005 or shift:
        y = time_stretch(y, RATE, stretch_factor=stretch, pitch_shift_in_semitones=shift, high_quality=True)
    out = np.zeros((2, n), np.float32)
    m = min(n, y.shape[1])
    out[:, :m] = y[:, :m]
    ramp = np.linspace(0, 1, 64, dtype=np.float32)
    out[:, :64] *= ramp
    out[:, -64:] *= ramp[::-1]
    return out


def phrase(beat: Path, other: Path, bpm: float) -> np.ndarray:
    """One bar on its own gets stale: three times the beat, then its neighbour."""
    first = render(beat, bpm)
    return np.concatenate([first] * 3 + [render(other, bpm)], axis=1) if bars_of(beat) == bars_of(other) == 1 else first


def write(kit: str, part: str, audio: np.ndarray) -> str:
    # Loudness of what sounds, not of the gaps.
    block = audio[:, : audio.shape[1] // 1024 * 1024].reshape(2, -1, 1024)
    power = (block**2).mean((0, 2))
    loud = power[power > power.max() * 0.01].mean()
    gain = 10 ** (LEVEL[part] / 20) / np.sqrt(loud + 1e-12)
    audio = audio * min(gain, 0.97 / (np.abs(audio).max() + 1e-9))
    name = f"{kit}/{part}.ogg"
    (OUT / kit).mkdir(parents=True, exist_ok=True)
    # libsndfile's Vorbis encoder overflows its stack on long writes.
    with sf.SoundFile(OUT / name, "w", RATE, 2, format="OGG", subtype="VORBIS", compression_level=0.35) as f:
        for i in range(0, audio.shape[1], 8192):
            f.write(audio[:, i : i + 8192].T)
    return name


def nearest(a: int, b: int) -> int:
    """Semitones from key a to key b, at most half an octave."""
    return (b - a + 6) % 12 - 6


def neighbour(path: Path) -> Path:
    """The next loop of the same series."""
    family = [p for p in ALL if p.parent == path.parent and re.sub(r"\d+$", "", p.stem) == re.sub(r"\d+$", "", path.stem)]
    return family[(family.index(path) + 1) % len(family)]


# ---- casting

PUNCH = {"hardstyle", "gabber", "hardtechno"}
DRUMS = {"kick", "kick2", "hats", "ride", "perc", "roll"}


def cast(spec: dict, rng: random.Random, used: set[Path]):
    pick: dict[str, tuple[Path, int]] = {}
    tunes = [p for p in find(spec["parts"]["hook"]) if p not in used]
    if not tunes:
        return None
    hook = rng.choice(tunes)
    key = key_of(hook)
    if key is None:
        key = guess(hook)
    move = 0
    if spec["genre"] in PUNCH:
        # The kick carries the key here, and it only has weight from f to a.
        move = min((nearest(key, k) for k in range(5, 10)), key=abs)
        key = (key + move) % 12
    pick["hook"] = (hook, move)
    taken = {hook}
    for part, pattern in spec["parts"].items():
        if part == "hook":
            continue
        pool = [p for p in find(pattern) if p not in taken]
        if not pool:
            continue
        fresh = [p for p in pool if p not in used] or pool
        if part in DRUMS:
            some = rng.sample(fresh, min(6, len(fresh)))
            # The main beat needs a kick you can march to.
            best = max(some, key=floor) if part == "kick" else some[0]
            pick[part] = (best, 0)
        else:
            others = [pick[k] for k in ("hook", "bass", "chords") if k in pick]
            options = []
            for p in rng.sample(fresh, min(30, len(fresh))):
                own = key_of(p)
                shifts = [nearest(own, key)] if own is not None else range(-4, 5)
                for s in shifts:
                    if abs(s) <= 5:
                        options.append((sum(friction(o, p, s - t) for o, t in others) + abs(s) * 0.01, REL[p], p, s))
            if not options:
                continue
            _, _, p, s = min(options)
            pick[part] = (p, s)
        taken.add(pick[part][0])
    used.add(hook)
    return key, pick


MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])


def guess(path: Path) -> int:
    notes = harmony(path).mean(0)
    return int(np.argmax([np.corrcoef(np.roll(MINOR, k), notes)[0, 1] for k in range(12)]))


def tonic(keys: list[int]) -> list[int]:
    """Orders the roots of a kit: home first."""
    good = {7: 2.1, 5: 2, 3: 1, 8: 1, 10: 1}
    return sorted(keys, key=lambda k: (-sum(good.get((o - k) % 12, 0) for o in keys), k))


def walk(folder: str, parts: dict[str, str], bpm: float, take: int):
    """All stems play the same sequence of roots, each the take that belongs to it."""
    files = {part: [p for p in ALL if REL[p].startswith(folder) and "ulti" not in REL[p] and "Hits" not in REL[p] and word in REL[p][len(folder) :] and bars_of(p)] for part, word in parts.items()}
    files = {part: found for part, found in files.items() if found}
    tuned = {part: {key_of(p) for p in found} - {None} for part, found in files.items() if part not in DRUMS}
    shared = set.intersection(*tuned.values()) if all(tuned.values()) else set()
    roots = tonic(sorted(shared or tuned["hook"]))
    road = {1: [0, 0, 0, 0], 2: [0, 0, 1, 1] if take % 2 else [0, 0, 0, 1]}.get(len(roots), [0, 0, 1, 2] if take % 2 else [0, 1, 0, 2])
    out = {}
    for part, found in files.items():
        number = lambda p: int((re.findall(r"(\d+)$", p.stem) or ["1"])[0])
        if part in DRUMS:
            first = take * 2 + (part == "kick2")
            out[part] = phrase(found[first % len(found)], found[(first + 1) % len(found)], bpm)
            continue
        bars = 0
        pieces = []
        while bars < 8:
            root = roots[road[(bars // 2) % 4]]
            same = sorted((p for p in found if key_of(p) == root), key=number)
            shift = 0
            if not same:
                same = sorted((p for p in found if key_of(p) == key_of(found[0])), key=number)
                shift = nearest(key_of(found[0]), root)
            p = same[(take + (part in ("soft", "hook2") and parts.get(part) in (parts.get("riff"), parts.get("hook")))) % len(same)]
            pieces.append(render(p, bpm, shift))
            bars += bars_of(p)
        out[part] = np.concatenate(pieces, axis=1)
    return roots[0], out


# ---- main


def main():
    only = sys.argv[1:]
    index_file = OUT / "kits.json"
    kits = [k for k in json.loads(index_file.read_text()) if only and k["genre"] not in only] if index_file.exists() else []
    count: dict[str, int] = {}

    def add(genre, style, bpm, key, parts: dict[str, np.ndarray], title=None):
        count[genre] = count.get(genre, 0) + 1
        kit = f"{genre}{count[genre]}"
        files = {part: write(kit, part, audio) for part, audio in parts.items()}
        bars = {part: round(audio.shape[1] / RATE * bpm / 240) for part, audio in parts.items()}
        kits.append({"id": kit, "genre": genre, "style": style, "bpm": bpm, "key": NAMES[key], "bars": bars, "files": files, **({"title": title} if title else {})})
        print(f"{kit:14} {style:16} {bpm:5.0f} {NAMES[key]:3} {' '.join(f'{p}:{b}' for p, b in bars.items())}", flush=True)

    wanted = lambda genre: not only or genre in only
    used: set[Path] = set()
    for i, spec in enumerate(CASTS):
        if not wanted(spec["genre"]):
            continue
        for n in range(spec["n"]):
            rng = random.Random(f"{i} {n}")
            chosen = cast(spec, rng, used)
            if not chosen:
                break
            key, pick = chosen
            bpm = rng.randint(*spec["bpm"])
            print("   ", {k: f"{p.stem}{s:+d}" for k, (p, s) in pick.items()})
            add(spec["genre"], spec["style"], bpm, key, {k: phrase(p, neighbour(p), bpm) if k in DRUMS else render(p, bpm, s) for k, (p, s) in pick.items()})
    for i, (genre, style, folder, bpm, parts) in enumerate(WALKS):
        if not wanted(genre) or not any(r.startswith(folder) for r in REL.values()):
            continue
        for take in range(2 if genre == "industrial" else 1):
            speed = bpm or float(re.search(r"(\d+)bpm", folder)[1])
            key, audio = walk(folder, parts, speed, take + i % 2)
            add(genre, style, speed, key, audio)
    for genre, style, folder, bpm, parts in SONGS:
        files = {part: next((p for p in ALL if p.parent.as_posix().endswith(folder) and (p.stem == name or folder.startswith(("berlin", "dutch")) and name in p.stem)), None) for part, name in parts.items()}
        if wanted(genre) and files["hook"]:
            files = {k: p for k, p in files.items() if p and bars_of(p)}
            key = guess(files.get("bass", files["hook"]))
            move = min((nearest(key, k) for k in range(5, 10)), key=abs) if genre in PUNCH else 0
            add(genre, style, bpm, (key + move) % 12, {k: render(p, bpm, 0 if k in DRUMS else move) for k, p in files.items()})
    if wanted("electropop"):
        for title, bpm in POP.items():
            song(title, bpm, add)
    index_file.write_text(json.dumps(kits, indent=1))
    print(len(kits), "kits")
    if not only or "sounds" in only:
        sounds()


KICKS = {"Distorted": "dist", "Color": "color", "Climax": "climax", "ZAAG": "zaag", "Gated": "gated", "PVC": "pvc", "Reverse_Bass": "reverse", "Bounce": "bounce", "Psy": "psy", "Laser": "laser"}
# What the vocoder says, in the order kits.ts expects: counting first, then commands.
WORDS = ["Vocoder01/German/1", "Vocoder01/German/2", "Vocoder01/German/3", "Vocoder01/German/4", "Vocoder02/German/Machine", "Vocoder01/German/Human", "Vocoder01/German/Rhythm", "Vocoder01/German/Function", "Vocoder01/German/Frequency", "Vocoder01/German/Synthetic", "Vocoder02/German/Energy", "Vocoder01/German/Input", "Vocoder01/German/Output"]
MULTIS = r"^(nasty-leads/Multis|rave-synths/Multis|.*euphoria/Multisamples|hi-nrg/Multisamples|industrial/.*Multisample)/"


def pitch(y: np.ndarray, low: float, high: float) -> float:
    """Median pitch as a MIDI number."""
    f = librosa.yin(y, fmin=low, fmax=high, sr=RATE, frame_length=4096)
    return float(np.median(librosa.hz_to_midi(f)))


def sounds():
    """Single sounds to play notes with: hardstyle kicks, vocoder words, sampled synthesisers."""
    bank: dict[str, dict[str, str] | list[str]] = {}

    def keep(path: Path, name: str, level: float, seconds: float) -> str:
        y = load(path)[:, : int(seconds * RATE)].copy()
        y[:, -256:] *= np.linspace(1, 0, min(256, y.shape[1]), dtype=np.float32)
        y *= min(10 ** (level / 20) / np.sqrt((y**2).mean() + 1e-12), 0.97 / (np.abs(y).max() + 1e-9))
        target = OUT / f"{name}.ogg"
        target.parent.mkdir(parents=True, exist_ok=True)
        with sf.SoundFile(target, "w", RATE, 2, format="OGG", subtype="VORBIS", compression_level=0.3) as f:
            for i in range(0, y.shape[1], 8192):
                f.write(y[:, i : i + 8192].T)
        return f"{name}.ogg"

    for path in sorted(HARD.glob("*Kick*.wav")):
        kind = next((v for k, v in KICKS.items() if k in path.stem), None)
        if not kind or "Fill" in path.stem or "STRANGE" in path.stem:
            continue
        y = load(path).mean(0)
        heard = pitch(y[int(len(y) * 0.45) : int(len(y) * 0.95)], 32, 130)
        named = re.search(r"_([A-G]#?)_\d", path.stem)
        note = round(heard)
        if named:
            want = NAMES.index(SHARP.get(named[1].lower(), named[1].lower()))
            note = min((want + 12 * o for o in range(1, 5)), key=lambda n: abs(n - heard))
        print(f"{path.stem:42} {heard:5.1f} -> {NAMES[note % 12]}{note // 12 - 1}")
        # The hardest kicks have no gap: the tail must reach the next one.
        bank.setdefault(f"kick{kind}", {})[f"{NAMES[note % 12]}{note // 12 - 1}"] = keep(path, f"kick/{path.stem.replace('#', 's')}", -9, 1)
    bank["robot"] = [keep(p, f"robot/{i}", -16, 3) for i, w in enumerate(WORDS) if (p := PACKS / f"robotic-synthpop/{w}.wav").exists()]

    groups: dict[str, dict[int, Path]] = {}
    for p in ALL:
        m = re.match(r"(.*?)[ _-]?([A-G])(#?)(-?\d)$", p.stem)
        if m and re.search(MULTIS, REL[p]):
            name = re.sub(r"[^a-z0-9]", "", m[1].removeprefix("OSE_").lower())
            groups.setdefault(name, {})[12 * (int(m[4]) + 1) + "C D EF G A B".index(m[2]) + bool(m[3])] = p
    for name, notes in groups.items():
        if len(notes) < 5:
            continue
        # Makers disagree about which C is c4. Listen to a few and move the whole set.
        off = [pitch(load(p).mean(0)[2000:60000], 30, 1500) - n for n, p in list(sorted(notes.items()))[:: max(1, len(notes) // 5)]]
        octave = round(float(np.median(off)) / 12) * 12
        # More than one octave is a wrong guess about a noisy sound.
        octave = octave if abs(octave) <= 12 else 0
        chosen = {n: p for n, p in notes.items() if n % 3 == 0} if len(notes) > 20 else notes
        bank[name] = {f"{NAMES[(n + octave) % 12]}{(n + octave) // 12 - 1}": keep(p, f"synth/{name}/{n + octave}", -18, 4) for n, p in sorted(chosen.items())}
        print(f"{name}: {len(bank[name])} notes, names off by {octave}")
    (OUT / "sounds.json").write_text(json.dumps(bank))


def song(title: str, bpm: int, add):
    """The stems of the pop songs have no names, so listen: low is bass, long is a pad."""
    here = [p for p in ALL if REL[p].startswith("electronic-pop/") and p.stem.lower().startswith(title.lower() + " - ")]
    number = {int(p.stem.rsplit(" ", 1)[1]): p for p in here}
    stems = [p for n, p in number.items() if n >= 5 and bars_of(p)]
    if 3 not in number or not bars_of(number[3]) or len(stems) < 3:
        return
    low, pulse, tonal = {}, {}, {}
    for p in stems:
        y = load(p).mean(0)
        spectrum = np.abs(np.fft.rfft(y)) ** 2
        freq = np.fft.rfftfreq(len(y), 1 / RATE)
        low[p] = spectrum[freq < 180].sum() / spectrum.sum()
        env = np.abs(y[: len(y) // 2048 * 2048]).reshape(-1, 2048).mean(1)
        pulse[p] = env.std() / (env.mean() + 1e-9)
        tonal[p] = librosa.feature.spectral_flatness(y=y).mean()
    noisy = {p for p in stems if tonal[p] > 0.12}
    tuned = [p for p in stems if p not in noisy]
    if len(tuned) < 2:
        return
    bass = max(tuned, key=low.get)
    rest = sorted((p for p in tuned if p != bass), key=pulse.get)
    parts = {"bass": bass, "kick": number[3], "chords": rest[0]}
    for slot, p in zip(("hook", "riff", "soft", "hook2"), reversed(rest[1:] or rest)):
        parts[slot] = p
    if noisy:
        parts["perc"] = sorted(noisy)[0]
    add("electropop", "synthpop", bpm, guess(bass), {k: render(p, bpm) for k, p in parts.items()}, title=None)


if __name__ == "__main__":
    main()
