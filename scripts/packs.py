# /// script
# requires-python = ">=3.11"
# ///
"""Fetches studio loops from MusicRadar's SampleRadar into .cache/packs.

The packs are royalty-free to use in music, but they may not be handed on as samples. So they
stay in the cache and out of the repository, and everybody fetches their own copy:

    uv run scripts/packs.py

Only the files we need are read out of the remote zips, not the whole archives.
"""
import io
import re
import struct
import sys
import time
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

BASE = "https://cdn.mos.musicradar.com/audio/"
# These three lie one folder higher than the rest.
ABOVE = {"musicradar-sampleradar-EBM-samples", "sampleradar-instant-hooks-samples", "sampleradar-techno-bass-samples"}
OUT = Path(__file__).parent.parent / ".cache/packs"
AGENT = {"User-Agent": "Mozilla/5.0"}

# Archive -> which files in it. Matched against the path without its top folder.
WANTED = {
    # Finished songs in stems
    "musicradar-dutch-house-samples": r"^Kit_\d+\(\d+BPM\)/Kit",
    "musicradar-rave-samples": r"^(Construction_Kits|Loops)/",
    "musicradar-bboy-electro-samples": r"^Construction",
    "musicradar-robotic-synthpop-samples": r"^(Mini_Kits|Vocoder0\d/(English|German))",
    "musicradar-electronic-pop-samples": r".",
    "musicradar-berlin-beat-samples": r"^Kit\d+\(\d+BPM\)/[^/]+$",
    # Kits in several keys
    "musicradar-industrial-samples": r"^Kit0[1235].*(Lines|Beats|Guitar|NoisePerc|Bass/Multi|Lead Synth/Multi)",
    "musicradar-industrial-metal-samples": r"^1[046]0bpm",
    "musicradar-eighties-samples": r"^Kit0[1-5] .*(?<!Hits)/[^/]+$",
    "musicradar-hi-nrg-samples": r"^(Kit\d [^/]+/(?!Drum Hits)|Multisamples)",
    "musicradar-italodisco-samples": r".",
    "musicradar-80s-heat-samples": r"^1[123]0bpm",
    "musicradar-sampleradar-EBM-samples": r"^(1\d\dbpm|Drum Hits)",
    "musicradar-future-rave-samples": r"^1\d0bpm|^136",
    "sampleradar-old-school-euphoria-samples": r"^(1\d\dbpm|Multisamples)",
    "musicradar-303-style-acid-samples": r"^(Basslines|High Arps|Basslines FX)/1(25|28|32)bpm",
    "musicradar-techno-125bpm": r"^(Bassline|Beats|Synths)",
    "musicradar-techno-130bpm": r"^(Bassline|Beats|Synths)",
    "musicradar-techno-132bpm": r"^(Bassline|Beats|Synths)",
    "sampleradar-techno-bass-samples": r"^1(28|30|34)bpm|^Kick",
    "musicradar-warehouse-techno-samples": r"^12[5-8]bpm",
    "musicradar-trance-samples": r"^(Basslines|Leads|Pads|Trance Piano|Drums/(Drum Loops|Kicks))",
    "musicradar-trance-essentials-samples": r"^(Synth|TB303|SH101|Beats)",
    "musicradar-trance-basics-samples": r"^(Beats|Loops|Rolls)",
    "musicradar-retro-video-game-samples": r"^(Beats|Loops)",
    "musicradar-8-bit-bonanza-samples": r"^(FM Arp|VocoBit Hits)",
    "sampleradar-instant-hooks-samples": r"^Synths/1(28|40|70)",
    "musicradar-distorted-drum-loops": r"^1(25|30|70)bpm",
    # Instruments to play notes on
    "musicradar-nasty-leads-samples": r"^Multis",
    "musicradar-rave-synths-samples": r"^Multis",
}


def request(url: str, first: int | None = None, last: int | None = None):
    head = {**AGENT, **({"Range": f"bytes={first}-{last}"} if first is not None else {})}
    return urllib.request.Request(url, headers=head, method="GET" if first is not None else "HEAD")


def fetch(url: str, first: int, last: int) -> bytes:
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request(url, first, last), timeout=60) as r:
                if r.status != 206:
                    raise OSError(f"{r.status} instead of a range")
                data = r.read()
            if len(data) == last - first + 1:
                return data
        except OSError as e:
            error = e
        time.sleep(1 + attempt * 2)
    raise OSError(f"gave up on {url}: {error}")


def size_of(url: str) -> int:
    # The name lookup likes to fail for a moment, on WSL above all.
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request(url), timeout=60) as r:
                return int(r.headers["Content-Length"])
        except OSError as e:
            error = e
        time.sleep(1 + attempt * 2)
    raise OSError(f"gave up on {url}: {error}")


def contents(url: str) -> list[zipfile.ZipInfo]:
    """Reads the table of contents from the end of the archive."""
    size = size_of(url)
    start = max(0, size - 500_000)
    tail = fetch(url, start, size - 1)
    # zipfile corrects offsets for data missing in front, undo that.
    archive = zipfile.ZipFile(io.BytesIO(tail))
    end = tail.rfind(b"PK\x05\x06")
    length, offset = struct.unpack("<II", tail[end + 12 : end + 20])
    shift = (end - length) - offset
    for info in archive.infolist():
        info.header_offset -= shift
    return archive.infolist()


def extract(url: str, info: zipfile.ZipInfo, target: Path):
    room = 30 + len(info.orig_filename.encode()) + 512
    raw = fetch(url, info.header_offset, info.header_offset + room + info.compress_size - 1)
    if raw[:4] != b"PK\x03\x04":
        raise OSError(f"no file header for {info.filename}")
    name, extra = struct.unpack("<HH", raw[26:30])
    body = raw[30 + name + extra :][: info.compress_size]
    data = zlib.decompress(body, -15) if info.compress_type == zipfile.ZIP_DEFLATED else body
    if zlib.crc32(data) != info.CRC:
        raise OSError(f"damaged: {info.filename}")
    target.parent.mkdir(parents=True, exist_ok=True)
    part = target.with_suffix(".part")
    part.write_bytes(data)
    part.rename(target)


def plan(pack: str):
    url = f"{BASE}{'' if pack in ABOVE else 'samples/'}{pack}.zip"
    short = re.sub(r"^(musicradar|sampleradar)-|-samples$|^musicradar-sampleradar-", "", pack)
    for info in contents(url):
        parts = Path(info.filename).parts
        if parts[0] == "__MACOSX" or ".." in parts or info.filename.startswith("/") or not re.search(r"\.(wav|aif)$", info.filename, re.I):
            continue
        inside = "/".join(parts[1:])
        target = OUT / short / inside
        if re.search(WANTED[pack], inside) and not target.exists():
            yield url, info, target


def main():
    with ThreadPoolExecutor(16) as pool:
        jobs = [job for found in pool.map(lambda p: list(plan(p)), WANTED) for job in found]
        total = sum(info.compress_size for _, info, _ in jobs) / 1e6
        print(f"{len(jobs)} files, {total:.0f} MB", flush=True)
        done = failed = 0
        for job in [pool.submit(extract, *j) for j in jobs]:
            try:
                job.result()
                done += 1
            except OSError as e:
                failed += 1
                print(e, file=sys.stderr)
            if done % 250 == 0:
                print(f"{done}/{len(jobs)}", flush=True)
        print(f"done: {done}, failed: {failed}")
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
