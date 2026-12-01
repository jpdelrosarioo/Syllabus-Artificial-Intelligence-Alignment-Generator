"""
SyllBase Promo V4 — 50.0s Obsidian & Neon Commercial Sound Design & Mastering
Tailored strictly to the 6-scene 50-second storyboard (0-8, 8-17, 17-26, 26-35, 35-43, 43-50s).
"""
import math
import os
import random
import struct
import subprocess
import wave

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PUBLIC = os.path.join(ROOT, 'public')
BUILD = os.path.join(os.path.dirname(__file__), 'build')
SFX_DIR = os.path.join(BUILD, 'sfx')
os.makedirs(SFX_DIR, exist_ok=True)

SR = 48000
DURATION = 50.0
BEAT = 60.0 / 118.0
BAR = BEAT * 4.0


def write_wav(path, left, right=None):
    if right is None:
        right = left
    n = min(len(left), len(right))
    peak = max(1e-9, max(max(abs(x) for x in left[:n]), max(abs(x) for x in right[:n])))
    scale = 0.92 / peak if peak > 0.92 else 1.0
    buf = bytearray(n * 4)
    for i in range(n):
        l = max(-32767, min(32767, int(left[i] * scale * 32767)))
        r = max(-32767, min(32767, int(right[i] * scale * 32767)))
        struct.pack_into('<hh', buf, i * 4, l, r)
    with wave.open(path, 'wb') as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(buf)


def gen_sub_boom(path, dur=1.6):
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    p1 = p2 = lp = 0.0
    rng = random.Random(401)
    for i in range(n):
        t = i / SR
        f = 29.0 + 62.0 * math.exp(-t * 10.0)
        p1 += 2.0 * math.pi * f / SR
        p2 += 2.0 * math.pi * (f * 2.0) / SR
        env = (1.0 - math.exp(-t * 240.0)) * math.exp(-t * 2.65)
        click = math.sin(2.0 * math.pi * 210.0 * t) * math.exp(-t * 90.0) * 0.45
        lp = lp * 0.92 + rng.uniform(-1, 1) * 0.08
        sig = math.tanh((math.sin(p1) * 0.85 + math.sin(p2) * 0.18) * env * 1.4 + click + lp * math.exp(-t * 15.0) * 0.5)
        L[i] = R[i] = sig
    write_wav(path, L, R)


def gen_shatter(path, dur=1.15):
    """Crystalline neon particle shatter burst (sparkling glass shards + crisp transient)."""
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    rng = random.Random(402)
    shards = [(rng.uniform(1400, 5600), rng.uniform(0.0, 0.24), rng.uniform(-0.85, 0.85), rng.uniform(4.5, 11.0)) for _ in range(26)]
    for i in range(n):
        t = i / SR
        sl = sr = 0.0
        # Initial crack transient
        crack = rng.uniform(-1, 1) * math.exp(-t * 55.0) * 0.55
        sl += crack
        sr += crack
        for freq, dly, pan, dec in shards:
            if t < dly:
                continue
            lt = t - dly
            v = math.sin(2.0 * math.pi * freq * lt) * math.exp(-lt * dec) * 0.11
            sl += v * (0.65 - pan * 0.35)
            sr += v * (0.65 + pan * 0.35)
        L[i] = math.tanh(sl)
        R[i] = math.tanh(sr)
    write_wav(path, L, R)


def gen_riser(path, dur=1.45):
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    rl, rr = random.Random(403), random.Random(404)
    lpl = lpr = bpl = bpr = p1 = p2 = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        c = u ** 2.3
        f1 = 200.0 * (2.0 ** (u * 2.3))
        p1 += 2.0 * math.pi * f1 / SR
        p2 += 2.0 * math.pi * (f1 * 1.5) / SR
        a = min(0.85, 0.02 + c * 0.56)
        lpl += a * (rl.uniform(-1, 1) - lpl)
        lpr += a * (rr.uniform(-1, 1) - lpr)
        bpl += (a * 0.38) * (lpl - bpl)
        bpr += (a * 0.38) * (lpr - bpr)
        fade = 1.0 if u < 0.94 else max(0.0, (1.0 - u) / 0.06)
        syn = (math.sin(p1) * 0.35 + math.sin(p2) * 0.22) * (0.25 + 0.75 * u)
        L[i] = ((lpl - bpl * 0.65) * 0.55 + syn * 0.45) * c * fade
        R[i] = ((lpr - bpr * 0.65) * 0.55 + syn * 0.45) * c * fade
    write_wav(path, L, R)


def gen_whoosh(path, dur=0.52, bright=True, pan_dir=1.0):
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    rl, rr = random.Random(405 if bright else 406), random.Random(407 if bright else 408)
    lpl = lpr = hpl = hpr = ps = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        env = math.sin(math.pi * (u ** 0.78)) ** 1.65
        a = (0.045 + 0.48 * env) if bright else (0.016 + 0.17 * env)
        lpl += a * (rl.uniform(-1, 1) - lpl)
        lpr += a * (rr.uniform(-1, 1) - lpr)
        hpl += (a * 0.28) * (lpl - hpl)
        hpr += (a * 0.28) * (lpr - hpr)
        ps += 2.0 * math.pi * ((240.0 if bright else 105.0) * (0.7 + 0.85 * env)) / SR
        body = math.sin(ps) * env * (0.12 if bright else 0.30)
        pan = (u - 0.5) * 1.15 * pan_dir
        L[i] = ((lpl - hpl) * 0.85 + body) * env * math.sqrt(max(0.0, 0.5 - pan * 0.4))
        R[i] = ((lpr - hpr) * 0.85 + body) * env * math.sqrt(max(0.0, 0.5 + pan * 0.4))
    write_wav(path, L, R)


def gen_glass_pop(path, pitch=1560.0):
    dur = 0.13
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    for i in range(n):
        t = i / SR
        s = (
            math.sin(2.0 * math.pi * pitch * t) * math.exp(-t * 130.0) * 0.55 +
            math.sin(2.0 * math.pi * (pitch * 1.5) * t) * math.exp(-t * 115.0) * 0.25 +
            math.sin(2.0 * math.pi * (pitch * 0.45) * t) * math.exp(-t * 50.0) * 0.35
        )
        L[i] = R[i] = s
    write_wav(path, L, R)


def gen_neon_shimmer(path, dur=1.65):
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    notes = [587.33, 739.99, 880.0, 1108.73, 1318.51, 1760.0]
    ph = [0.0] * len(notes)
    for i in range(n):
        t = i / SR
        u = t / dur
        env = math.sin(math.pi * u) ** 0.85
        sl = sr = 0.0
        for idx, f in enumerate(notes):
            on = idx * 0.08
            if t < on:
                continue
            lt = t - on
            ne = (1.0 - math.exp(-lt * 45.0)) * math.exp(-lt * 2.0)
            ph[idx] += 2.0 * math.pi * f * (1.0 + 0.003 * math.sin(2.0 * math.pi * (2.6 + idx * 0.3) * t)) / SR
            v = math.sin(ph[idx]) * ne * (0.22 / (1.0 + idx * 0.15))
            pan = (idx / (len(notes) - 1)) - 0.5
            sl += v * (0.65 - pan * 0.45)
            sr += v * (0.65 + pan * 0.45)
        L[i] = sl * env
        R[i] = sr * env
    write_wav(path, L, R)


def gen_chord(path, dur=2.2):
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    freqs = [(293.66, 0.26, 0.0), (587.33, 0.30, -0.35), (739.99, 0.24, 0.35),
             (880.00, 0.22, -0.2), (1108.73, 0.16, 0.25), (1318.51, 0.13, 0.0)]
    for i in range(n):
        t = i / SR
        sl = sr = 0.0
        for idx, (f, amp, pan) in enumerate(freqs):
            dly = idx * 0.025
            if t < dly:
                continue
            lt = t - dly
            env = (1.0 - math.exp(-lt * 85.0)) * math.exp(-lt * (1.75 + idx * 0.18))
            v = (math.sin(2.0 * math.pi * f * lt) + 0.14 * math.sin(4.0 * math.pi * f * lt)) * amp * env
            sl += v * (0.7 - pan * 0.35)
            sr += v * (0.7 + pan * 0.35)
        L[i] = sl
        R[i] = sr
    write_wav(path, L, R)


def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"FFmpeg failed:\n{p.stderr}")


def main():
    print("Synthesizing Obsidian/Neon commercial SFX...")
    sub_boom = os.path.join(SFX_DIR, 'sub_boom.wav')
    shatter = os.path.join(SFX_DIR, 'shatter.wav')
    riser = os.path.join(SFX_DIR, 'riser.wav')
    whoosh_r = os.path.join(SFX_DIR, 'whoosh_r.wav')
    whoosh_l = os.path.join(SFX_DIR, 'whoosh_l.wav')
    whoosh_deep = os.path.join(SFX_DIR, 'whoosh_deep.wav')
    pop_hi = os.path.join(SFX_DIR, 'pop_hi.wav')
    pop_mid = os.path.join(SFX_DIR, 'pop_mid.wav')
    shimmer = os.path.join(SFX_DIR, 'shimmer.wav')
    chord = os.path.join(SFX_DIR, 'chord.wav')

    gen_sub_boom(sub_boom)
    gen_shatter(shatter)
    gen_riser(riser, dur=1.45)
    gen_whoosh(whoosh_r, dur=0.50, bright=True, pan_dir=1.0)
    gen_whoosh(whoosh_l, dur=0.50, bright=True, pan_dir=-1.0)
    gen_whoosh(whoosh_deep, dur=0.72, bright=False, pan_dir=1.0)
    gen_glass_pop(pop_hi, pitch=1680.0)
    gen_glass_pop(pop_mid, pitch=1220.0)
    gen_neon_shimmer(shimmer)
    gen_chord(chord)

    music_src = os.path.join(PUBLIC, 'music.mp3')
    el_swoosh = os.path.join(PUBLIC, 'sfx', 'swoosh.mp3')
    el_click = os.path.join(PUBLIC, 'sfx', 'click.mp3')
    el_logo = os.path.join(PUBLIC, 'sfx', 'logo-hit.mp3')
    el_chime = os.path.join(PUBLIC, 'sfx', 'chime.mp3')

    # Extend music.mp3 (46.0s) cleanly on bar 16 -> bar 12 to exact 50.0s
    music_ext = os.path.join(BUILD, 'music_50s.wav')
    split_a = BAR * 16.0  # 32.542s
    loop_from = BAR * 12.0 # 24.407s
    xfade = BEAT
    print("Mastering 50.0s driving 118 BPM soundtrack...")
    run([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-i', music_src,
        '-filter_complex',
        f"[0:a]aresample={SR},aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=2[m1][m2];"
        f"[m1]atrim=0:{split_a + xfade:.4f},asetpts=PTS-STARTPTS[p1];"
        f"[m2]atrim={loop_from:.4f}:{loop_from + (DURATION - split_a) + 1.2:.4f},asetpts=PTS-STARTPTS[p2];"
        f"[p1][p2]acrossfade=d={xfade:.4f}:c1=tri:c2=tri,"
        f"atrim=0:{DURATION:.3f},"
        f"volume='if(lt(t,0.12), t/0.12, "
        f"if(lt(t,2.15), 0.78, "
        f"if(lt(t,7.6), 0.72, "
        f"if(lt(t,41.8), 0.68, "
        f"if(lt(t,43.0), 0.44, "
        f"if(lt(t,48.2), 0.86, max(0, 0.86*(50.0-t)/1.8)))))))':eval=frame,"
        f"highpass=f=30,equalizer=f=100:t=q:w=1.2:g=1.5,equalizer=f=10000:t=q:w=1.0:g=1.8[out]",
        '-map', '[out]', '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', music_ext
    ])

    # Frame-locked cues strictly matched to the 6-Scene 50-Second Storyboard
    cues = [
        # Scene 1: The Hook & App Reveal (0:00 - 0:08)
        (0.05, sub_boom,   0.95, 1.00),  # "BUILT FOR SPEED" slam
        (0.08, el_swoosh,  0.60, 1.08),
        (2.15, shatter,    0.95, 1.00),  # Neon particle shatter!
        (2.18, sub_boom,   0.78, 1.15),  # Shatter impact weight
        (3.05, shimmer,    0.72, 1.00),  # 3D bezel-less device materializes from particles
        (3.20, whoosh_deep,0.75, 0.96),
        (7.55, whoosh_r,   0.88, 1.08),  # Fast snap-zoom into interface

        # Scene 2: Core Dashboard / Main View (0:08 - 0:17)
        (8.00, el_swoosh,  0.72, 1.00),  # Rapid whip-pan into SyllBase Dashboard
        (8.45, pop_mid,    0.65, 1.00),  # "SEAMLESS CONTROL" kinetic side-text
        (9.30, pop_hi,     0.62, 0.96),  # KPI cards elevate in Z-space
        (9.90, pop_hi,     0.62, 1.04),  # Upcoming Deadlines & Time Management lift
        (10.50, pop_hi,    0.62, 1.12),  # Quick Actions & Quality Snapshot lift
        (11.10, pop_hi,    0.62, 1.20),  # Program Compliance & Recent Activity lift
        (13.20, el_click,  0.85, 1.02),  # Glowing light pulse taps "+ New Syllabus"!
        (13.26, el_chime,  0.55, 1.08),  # Clean neon highlight confirmation
        (16.65, whoosh_l,  0.84, 1.00),  # Seamless match-cut slide

        # Scene 3: Secondary Feature & Navigation (0:17 - 0:26)
        (17.00, el_swoosh, 0.68, 0.96),  # Slide into Curriculum feature screen
        (17.55, pop_mid,   0.65, 1.05),  # "INSTANT WORKFLOW" pops beside device
        (18.50, shimmer,   0.66, 1.06),  # Low-angle glide + neon light trails tracing cards
        (21.20, pop_hi,    0.58, 1.00),  # Trail hits Subjects table
        (21.70, shimmer,   0.58, 0.94),
        (25.60, whoosh_deep,0.92, 1.12), # Aggressive snap-zoom out & 3D rotation

        # Scene 4: Deep UI Layers & Precision (0:26 - 0:35)
        (26.00, sub_boom,  0.78, 1.10),  # 3D reveal of Analytics & Quality Dashboard
        (26.55, pop_mid,   0.65, 1.02),  # "ZERO FRICTION" side-text
        (27.30, whoosh_r,  0.65, 1.15),  # 5 real UI glass planes separate in 3D space!
        (27.45, pop_hi,    0.58, 0.95),
        (27.75, pop_hi,    0.58, 1.05),
        (28.05, pop_hi,    0.58, 1.15),
        (28.35, pop_hi,    0.58, 1.25),
        (28.65, shimmer,   0.55, 1.04),
        (32.30, whoosh_l,  0.76, 1.18),  # Planes snap crisply back together flat!
        (32.55, el_click,  0.82, 0.95),  # Magnetic snap-lock click
        (34.65, whoosh_deep,0.88, 0.96), # Fast zoom-out into Bento grid

        # Scene 5: All-In-One Bento Grid Showcase (0:35 - 0:43)
        (35.00, sub_boom,  0.72, 1.08),  # Bento cascade launches
        (35.30, pop_mid,   0.60, 0.96),  # Real reference screens cascade in mid-air
        (35.52, pop_mid,   0.60, 1.02),
        (35.74, pop_mid,   0.60, 1.08),
        (35.96, pop_mid,   0.60, 1.14),
        (36.18, pop_mid,   0.60, 1.20),
        (36.40, pop_mid,   0.60, 1.26),
        (36.85, el_chime,  0.48, 1.02),  # "EVERYTHING IN ONE"
        (38.20, shimmer,   0.55, 0.96),  # Orbit neon sheen
        (41.55, riser,     0.92, 1.00),  # Tension riser into Logo Lockup!

        # Scene 6: Logo Lockup & Call-to-Action (0:43 - 0:50)
        (42.90, whoosh_r,  0.90, 1.14),  # High-speed whip-pan & convergence
        (42.95, el_logo,   0.88, 1.00),  # Logo hit impacts right on convergence!
        (43.62, sub_boom,  1.00, 0.92),  # Massive obsidian logo lockup impact
        (45.15, shimmer,   0.65, 1.00),  # "THE NEXT STANDARD"
        (46.20, chord,     0.90, 1.00),  # "TRY SYLLBASE TODAY" crystalline resolve
        (46.30, el_chime,  0.55, 1.04),
    ]

    inputs = ['-i', music_ext]
    fparts = ['[0:a]aformat=sample_fmts=fltp:channel_layouts=stereo[bg]']
    labels = ['[bg]']
    for idx, (t_sec, path, vol, speed) in enumerate(cues, start=1):
        inputs.extend(['-i', path])
        ms = int(round(t_sec * 1000))
        rate_f = f"asetrate={int(round(SR * speed))},aresample={SR}" if abs(speed - 1.0) > 0.001 else f"aresample={SR}"
        fparts.append(f"[{idx}:a]{rate_f},aformat=sample_fmts=fltp:channel_layouts=stereo,volume={vol:.3f},adelay={ms}|{ms}[s{idx}]")
        labels.append(f"[s{idx}]")

    fparts.append(
        f"{''.join(labels)}amix=inputs={len(labels)}:duration=first:dropout_transition=0:normalize=0,"
        f"highpass=f=28,alimiter=limit=0.92:attack=2:release=45,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9,"
        f"atrim=0:{DURATION:.3f},"
        f"afade=t=out:st={DURATION - 0.55:.3f}:d=0.55[master]"
    )

    fscript = os.path.join(BUILD, 'audio_filter.txt')
    with open(fscript, 'w', encoding='utf-8') as f:
        f.write(';\n'.join(fparts))

    master_wav = os.path.join(BUILD, 'master_audio.wav')
    master_m4a = os.path.join(BUILD, 'master_audio.m4a')
    run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-/filter_complex', fscript, '-map', '[master]', '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', master_wav])
    run(['ffmpeg', '-y', '-loglevel', 'error', '-i', master_wav, '-c:a', 'aac', '-b:a', '256k', '-ar', str(SR), '-ac', '2', master_m4a])

    p = subprocess.run(['ffmpeg', '-i', master_wav, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
    for line in p.stderr.splitlines():
        if 'mean_volume' in line or 'max_volume' in line or 'Duration' in line:
            print(' ', line.strip())
    print("Master 50s audio ready:", master_m4a)


if __name__ == '__main__':
    main()
