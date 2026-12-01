"""
SyllBase Promo V3 — Studio Sound Design & Mastering Pipeline
Generates custom synthesized SFX (sub-booms, tension risers, stereo whooshes,
tactile UI ticks, AI/OCR crystalline scans, major-9th resolve chimes), seamlessly
extends the 118 BPM background track to 57.0s on the exact bar grid, places all
frame-accurate SFX cues across every transition and micro-interaction, and masters
to -14 LUFS / -1.0 dBTP (Facebook / Instagram / Spotify / X loudness standard).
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
DURATION = 57.0
BEAT = 60.0 / 118.0  # 0.508474576s
BAR = BEAT * 4.0     # 2.033898305s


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


def gen_sub_boom(path):
    """Deep cinematic sub-bass impact drop (78Hz -> 30Hz + warm punch transient)."""
    dur = 1.65
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    phase = 0.0
    phase2 = 0.0
    rng = random.Random(101)
    lp = 0.0
    for i in range(n):
        t = i / SR
        freq = 30.0 + 58.0 * math.exp(-t * 9.5)
        phase += 2.0 * math.pi * freq / SR
        phase2 += 2.0 * math.pi * (freq * 2.0) / SR
        env = (1.0 - math.exp(-t * 220.0)) * math.exp(-t * 2.75)
        # Transient punch click in first 18ms
        click = math.sin(2.0 * math.pi * 190.0 * t) * math.exp(-t * 95.0) * 0.45
        # Low-passed noise thump
        lp = lp * 0.92 + (rng.uniform(-1, 1)) * 0.08
        thump = lp * math.exp(-t * 14.0) * 0.55
        sub = math.sin(phase) * 0.85 + math.sin(phase2) * 0.18
        sig = math.tanh((sub * env + click + thump) * 1.35)
        L[i] = sig * 0.9
        R[i] = sig * 0.9
    write_wav(path, L, R)


def gen_riser(path, dur=1.9):
    """Glossy upward tension riser: stereo resonant air sweep + ascending harmonic fifth."""
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    rng_l = random.Random(202)
    rng_r = random.Random(203)
    lp_l = lp_r = bp_l = bp_r = 0.0
    p1 = p2 = p3 = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        curve = u ** 2.35
        # Pitch sweep from A3 to A5 + E5 fifth
        f1 = 180.0 * (2.0 ** (u * 2.2))
        f2 = f1 * 1.498
        f3 = f1 * 2.0
        p1 += 2.0 * math.pi * f1 / SR
        p2 += 2.0 * math.pi * f2 / SR
        p3 += 2.0 * math.pi * f3 / SR
        # Stereo filtered noise sweep
        alpha = min(0.85, 0.015 + curve * 0.55)
        nl = rng_l.uniform(-1, 1)
        nr = rng_r.uniform(-1, 1)
        lp_l += alpha * (nl - lp_l)
        lp_r += alpha * (nr - lp_r)
        bp_l += (alpha * 0.4) * (lp_l - bp_l)
        bp_r += (alpha * 0.4) * (lp_r - bp_r)
        noise_l = (lp_l - bp_l * 0.65)
        noise_r = (lp_r - bp_r * 0.65)
        # Sharp cutoff at end for crisp impact transition
        fade_out = 1.0 if u < 0.94 else max(0.0, (1.0 - u) / 0.06)
        env = curve * fade_out
        synth = (math.sin(p1) * 0.35 + math.sin(p2) * 0.25 + math.sin(p3) * 0.14) * (0.25 + 0.75 * u)
        L[i] = (noise_l * 0.58 + synth * 0.42) * env
        R[i] = (noise_r * 0.58 + synth * 0.42) * env
    write_wav(path, L, R)


def gen_whoosh(path, dur=0.58, bright=True, pan_dir=1.0):
    """Aerodynamic stereo whoosh that pans across the field."""
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    rng_l = random.Random(301 if bright else 302)
    rng_r = random.Random(303 if bright else 304)
    lp_l = lp_r = hp_l = hp_r = 0.0
    p_sub = 0.0
    for i in range(n):
        t = i / SR
        u = t / dur
        # Bell-shaped envelope peaking at 42%
        env = math.sin(math.pi * (u ** 0.78)) ** 1.6
        a_cut = (0.04 + 0.46 * env) if bright else (0.015 + 0.16 * env)
        nl = rng_l.uniform(-1, 1)
        nr = rng_r.uniform(-1, 1)
        lp_l += a_cut * (nl - lp_l)
        lp_r += a_cut * (nr - lp_r)
        hp_l += (a_cut * 0.28) * (lp_l - hp_l)
        hp_r += (a_cut * 0.28) * (lp_r - hp_r)
        body_f = (220.0 if bright else 110.0) * (0.7 + 0.9 * env)
        p_sub += 2.0 * math.pi * body_f / SR
        body = math.sin(p_sub) * env * (0.12 if bright else 0.28)
        pan = (u - 0.5) * 1.15 * pan_dir
        gl = math.sqrt(max(0.0, 0.5 - pan * 0.4))
        gr = math.sqrt(max(0.0, 0.5 + pan * 0.4))
        L[i] = ((lp_l - hp_l) * 0.85 + body) * env * gl
        R[i] = ((lp_r - hp_r) * 0.85 + body) * env * gr
    write_wav(path, L, R)


def gen_ui_tick(path, pitch=1480.0):
    """Apple/Vercel style tactile glass micro-click."""
    dur = 0.11
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    for i in range(n):
        t = i / SR
        env1 = math.exp(-t * 145.0)
        env2 = math.exp(-t * 58.0)
        s = (
            math.sin(2.0 * math.pi * pitch * t) * env1 * 0.55 +
            math.sin(2.0 * math.pi * (pitch * 1.5) * t) * env1 * 0.25 +
            math.sin(2.0 * math.pi * (pitch * 0.42) * t) * env2 * 0.35
        )
        L[i] = s
        R[i] = s
    write_wav(path, L, R)


def gen_ai_scan(path, dur=1.45):
    """Crystalline shimmering scanner sweep for AI Checker & COR OCR."""
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98]
    phases = [0.0] * len(notes)
    for i in range(n):
        t = i / SR
        u = t / dur
        env = math.sin(math.pi * u) ** 0.85
        sl = sr = 0.0
        for idx, f in enumerate(notes):
            # Subtle shimmer detune + staggered onset
            onset = idx * 0.09
            if t < onset:
                continue
            lt = t - onset
            n_env = (1.0 - math.exp(-lt * 45.0)) * math.exp(-lt * 2.1)
            detune = 1.0 + 0.0025 * math.sin(2.0 * math.pi * (2.5 + idx * 0.4) * t)
            phases[idx] += 2.0 * math.pi * f * detune / SR
            val = math.sin(phases[idx]) * n_env * (0.24 / (1.0 + idx * 0.18))
            pan = (idx / (len(notes) - 1)) - 0.5
            sl += val * (0.65 - pan * 0.5)
            sr += val * (0.65 + pan * 0.5)
        L[i] = sl * env
        R[i] = sr * env
    write_wav(path, L, R)


def gen_chord_win(path, dur=1.8):
    """Warm major-9th crystalline resolution chord (C5-E5-G5-B5-D6 + soft octave bass)."""
    n = int(SR * dur)
    L, R = [0.0] * n, [0.0] * n
    freqs = [(261.63, 0.28, 0.0), (523.25, 0.30, -0.35), (659.25, 0.25, 0.35),
             (783.99, 0.22, -0.2), (987.77, 0.16, 0.25), (1174.66, 0.13, 0.0)]
    for i in range(n):
        t = i / SR
        sl = sr = 0.0
        for idx, (f, amp, pan) in enumerate(freqs):
            delay = idx * 0.022
            if t < delay:
                continue
            lt = t - delay
            env = (1.0 - math.exp(-lt * 95.0)) * math.exp(-lt * (2.0 + idx * 0.22))
            v = (math.sin(2.0 * math.pi * f * lt) + 0.15 * math.sin(4.0 * math.pi * f * lt)) * amp * env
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
    print("Synthesizing bespoke studio SFX...")
    sub_boom = os.path.join(SFX_DIR, 'sub_boom.wav')
    riser_main = os.path.join(SFX_DIR, 'riser_main.wav')
    riser_short = os.path.join(SFX_DIR, 'riser_short.wav')
    whoosh_r = os.path.join(SFX_DIR, 'whoosh_r.wav')
    whoosh_l = os.path.join(SFX_DIR, 'whoosh_l.wav')
    whoosh_deep = os.path.join(SFX_DIR, 'whoosh_deep.wav')
    tick_hi = os.path.join(SFX_DIR, 'tick_hi.wav')
    tick_mid = os.path.join(SFX_DIR, 'tick_mid.wav')
    ai_scan = os.path.join(SFX_DIR, 'ai_scan.wav')
    chord_win = os.path.join(SFX_DIR, 'chord_win.wav')

    gen_sub_boom(sub_boom)
    gen_riser(riser_main, dur=1.85)
    gen_riser(riser_short, dur=1.15)
    gen_whoosh(whoosh_r, dur=0.52, bright=True, pan_dir=1.0)
    gen_whoosh(whoosh_l, dur=0.52, bright=True, pan_dir=-1.0)
    gen_whoosh(whoosh_deep, dur=0.72, bright=False, pan_dir=1.0)
    gen_ui_tick(tick_hi, pitch=1680.0)
    gen_ui_tick(tick_mid, pitch=1220.0)
    gen_ai_scan(ai_scan, dur=1.55)
    gen_chord_win(chord_win, dur=1.9)

    # Real ElevenLabs assets already in promo/public/
    music_src = os.path.join(PUBLIC, 'music.mp3')
    el_swoosh = os.path.join(PUBLIC, 'sfx', 'swoosh.mp3')
    el_click = os.path.join(PUBLIC, 'sfx', 'click.mp3')
    el_logo = os.path.join(PUBLIC, 'sfx', 'logo-hit.mp3')
    el_chime = os.path.join(PUBLIC, 'sfx', 'chime.mp3')
    el_typing = os.path.join(PUBLIC, 'sfx', 'typing.mp3')

    # Step 1: Seamlessly extend music.mp3 (46.0s, 118 BPM) on exact bar boundaries to 57.5s
    # Bar 16 = 32.542s, Bar 8 = 16.271s -> splicing [0..32.542] with [16.271..41.23] using 1-beat crossfade gives 57.5s seamlessly!
    music_ext = os.path.join(BUILD, 'music_extended.wav')
    split_a = BAR * 16.0  # 32.542s
    loop_from = BAR * 8.0 # 16.271s
    xfade = BEAT          # 0.508s
    print(f"Extending 118 BPM music bed seamlessly to {DURATION}s...")
    run([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-i', music_src,
        '-filter_complex',
        f"[0:a]aresample={SR},aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=2[m1][m2];"
        f"[m1]atrim=0:{split_a + xfade:.4f},asetpts=PTS-STARTPTS[p1];"
        f"[m2]atrim={loop_from:.4f}:{loop_from + (DURATION - split_a) + 1.2:.4f},asetpts=PTS-STARTPTS[p2];"
        f"[p1][p2]acrossfade=d={xfade:.4f}:c1=tri:c2=tri,"
        f"atrim=0:{DURATION:.3f},"
        # Dynamic energy automation: full punch on hook, gentle breath on dense UI, dip before finale hit, swell on finale, smooth tail fade
        f"volume='if(lt(t,0.15), t/0.15, "
        f"if(lt(t,4.85), 0.78, "
        f"if(lt(t,5.08), 0.42, "
        f"if(lt(t,9.15), 0.84, "
        f"if(lt(t,49.85), 0.66, "
        f"if(lt(t,50.85), 0.48, "
        f"if(lt(t,55.2), 0.88, max(0, 0.88*(57.0-t)/1.8))))))))':eval=frame,"
        # Warm mastering EQ: gentle sub tight + air sheen
        f"highpass=f=32,equalizer=f=120:t=q:w=1.2:g=1.2,equalizer=f=9500:t=q:w=1.0:g=1.6[out]",
        '-map', '[out]', '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', music_ext
    ])

    # Step 2: Build frame-accurate SFX timeline (time_sec, path, vol, speed_pitch_factor)
    # Synced strictly to the 10-scene storyboard & 118 BPM beat grid!
    cues = [
        # --- SCENE 0: HOOK (0.00 - 5.08s) ---
        (0.00, sub_boom,   0.95, 1.00),  # Frame-0 attention grab!
        (0.05, el_swoosh,  0.55, 1.08),  # Floating chaos cards snap in
        (1.02, tick_hi,    0.75, 1.00),  # Beat 2: "18 WEEKS"
        (1.52, tick_hi,    0.75, 1.12),  # Beat 3: "7 STEPS"
        (2.03, tick_hi,    0.80, 1.24),  # Beat 4: "4 SIGN-OFFS"
        (2.54, el_click,   0.70, 1.00),  # Red errors flip to Cobalt checks
        (3.25, riser_main, 0.85, 1.00),  # Tension riser into Brand Reveal!

        # --- SCENE 1: BRAND REVEAL (5.08 - 9.15s) ---
        (4.42, el_logo,    0.82, 1.00),  # Logo-hit peak lands right at 5.08s!
        (5.08, sub_boom,   1.00, 0.94),  # Massive clean impact on "SyllBase"
        (6.10, tick_mid,   0.60, 1.00),  # Role orbit badges pop in
        (6.35, tick_mid,   0.55, 1.08),
        (6.60, tick_mid,   0.55, 1.16),
        (7.12, el_chime,   0.38, 1.05),  # Security & Google Sign-In badge glint
        (8.85, whoosh_deep,0.82, 1.00),  # Z-axis dolly push-through

        # --- SCENE 2: COMMAND DASHBOARD (9.15 - 14.24s) ---
        (9.15, el_swoosh,  0.65, 0.96),  # Dashboard 3D glass window lands
        (9.80, tick_hi,    0.55, 1.00),  # KPI counter 1
        (10.15, tick_hi,   0.55, 1.06),  # KPI counter 2
        (10.50, tick_hi,   0.55, 1.12),  # KPI counter 3
        (11.40, el_typing, 0.55, 1.15),  # Global search typing
        (12.80, tick_mid,  0.62, 1.00),  # Academic Year / Quick Action click
        (13.98, whoosh_r,  0.85, 1.00),  # Directional whip-pan into Builder

        # --- SCENE 3: 7-STEP BUILDER & PDF IMPORT (14.24 - 20.34s) ---
        (14.24, el_swoosh, 0.62, 1.06),  # Builder morph settles
        (14.85, tick_hi,   0.55, 0.95),  # Step 1
        (15.25, tick_hi,   0.55, 1.02),  # Step 2
        (15.65, tick_hi,   0.55, 1.09),  # Step 3 (18-Week Plan)
        (16.05, tick_hi,   0.55, 1.16),  # Step 4
        (16.45, tick_hi,   0.55, 1.23),  # Step 5 (APA 7)
        (16.85, tick_hi,   0.55, 1.30),  # Step 6 (100% Grading)
        (17.25, el_click,  0.65, 1.05),  # Step 7 + PDF Smart Scan beam
        (17.65, ai_scan,   0.55, 1.10),  # PDF extraction shimmer
        (19.05, tick_mid,  0.60, 1.00),  # Version v3 + DOCX export badge
        (20.05, whoosh_l,  0.85, 0.95),  # Luminous beam wipe into AI Generator

        # --- SCENE 4: AI SYLLABUS GENERATOR (20.34 - 25.42s) ---
        (20.34, sub_boom,  0.72, 1.12),  # Dark AI mode ignites
        (20.85, ai_scan,   0.78, 0.96),  # Gemini sparkle emblem awakens
        (21.55, tick_hi,   0.52, 0.98),  # Stage 1..7 rapid pipeline ticks
        (21.95, tick_hi,   0.52, 1.04),
        (22.35, tick_hi,   0.52, 1.10),
        (22.75, tick_hi,   0.52, 1.16),
        (23.15, tick_hi,   0.52, 1.22),
        (23.55, tick_hi,   0.52, 1.28),
        (23.95, tick_hi,   0.58, 1.34),
        (24.30, el_chime,  0.50, 1.00),  # "Draft ready" glow!
        (25.15, whoosh_deep,0.75, 1.05), # Match-cut hero object morph

        # --- SCENE 5: HYBRID AI COMPLIANCE CHECKER (25.42 - 32.54s) ---
        (25.42, el_swoosh, 0.58, 1.02),  # Checker morphs from sparkle emblem
        (25.85, ai_scan,   0.72, 1.04),  # Hybrid rule + semantic analysis scan
        (27.45, chord_win, 0.80, 1.00),  # Score ring crosses 79% -> hits 100% Excellent!
        (27.60, el_chime,  0.48, 1.06),  # Sparkle confirmation
        (28.60, tick_mid,  0.52, 1.00),  # 6 Quality Areas cascade
        (28.85, tick_mid,  0.52, 1.05),
        (29.10, tick_mid,  0.52, 1.10),
        (30.40, el_click,  0.65, 1.00),  # Accept / Edit / Reject recommendation click
        (32.25, whoosh_r,  0.82, 1.00),  # Card lifts into Review Conveyor

        # --- SCENE 6: 4-STAGE REVIEW CHAIN, CHAT & SIGNATURES (32.54 - 38.64s) ---
        (32.54, el_swoosh, 0.62, 0.98),  # Conveyor enters
        (33.30, el_click,  0.72, 0.96),  # Stage 1: Dean Cleared
        (34.32, el_click,  0.72, 1.04),  # Stage 2: Asst. VPAA Cleared
        (35.34, el_click,  0.72, 1.12),  # Stage 3: LIC Director Cleared
        (36.36, chord_win, 0.85, 1.04),  # Stage 4: VPAA FINAL APPROVAL!
        (36.40, sub_boom,  0.55, 1.18),  # Crisp approval stamp weight
        (37.35, tick_hi,   0.60, 1.10),  # Digital Signature + Chat bubble pop
        (38.35, whoosh_deep,0.80, 0.94), # 3D Bento zoom-out reveal

        # --- SCENE 7: REPOSITORY, COMPLIANCE, ANALYTICS & ADMIN BENTO (38.64 - 44.75s) ---
        (38.64, el_swoosh, 0.64, 1.04),  # Bento grid settles
        (39.15, tick_mid,  0.56, 1.00),  # Tile 1: Repository
        (39.45, tick_mid,  0.56, 1.06),  # Tile 2: Compliance Monitoring
        (39.75, tick_mid,  0.56, 1.12),  # Tile 3: Analytics
        (40.05, tick_mid,  0.56, 1.18),  # Tile 4: Reports & Exports
        (40.35, tick_mid,  0.56, 1.24),  # Tile 5: Curriculum & Users
        (40.65, tick_mid,  0.56, 1.30),  # Tile 6: Audit Log
        (42.20, el_click,  0.55, 1.08),  # Filter / export highlight
        (44.48, whoosh_l,  0.88, 1.08),  # Diagonal Glass Optical Shutter Wipe!

        # --- SCENE 8: STUDENT COR OCR, BILINGUAL & DARK/AMOLED MODE (44.75 - 50.85s) ---
        (44.75, sub_boom,  0.70, 1.06),  # Sleek Dark/AMOLED mode slam
        (45.25, ai_scan,   0.78, 1.08),  # COR OCR Laser scan beam
        (46.85, el_chime,  0.52, 1.10),  # Student COR Verified!
        (47.90, el_click,  0.74, 1.05),  # English -> Filipino instant toggle
        (49.05, el_click,  0.70, 1.15),  # Light / Dark / AMOLED mode toggle
        (49.70, riser_short,0.88, 1.00), # Tension riser into Grand Finale!

        # --- SCENE 9: GRAND FINALE & CTA (50.85 - 57.00s) ---
        (50.20, el_logo,   0.85, 0.98),  # Logo hit impacts right on 50.85s!
        (50.85, sub_boom,  1.00, 0.92),  # Hero finale bass drop
        (52.35, chord_win, 0.85, 1.00),  # "Syllabi, simplified." shimmer
        (53.90, el_click,  0.75, 1.02),  # CTA button tap ripple
        (54.05, el_chime,  0.60, 1.04),  # Final glistening brand chime
    ]

    inputs = ['-i', music_ext]
    filter_parts = ['[0:a]aformat=sample_fmts=fltp:channel_layouts=stereo[bg]']
    mix_labels = ['[bg]']

    for idx, (t_sec, path, vol, speed) in enumerate(cues, start=1):
        inputs.extend(['-i', path])
        delay_ms = int(round(t_sec * 1000))
        # Subtle alternating stereo placement on ticks/clicks for wide modern ad polish
        pan_hint = ''
        if abs(speed - 1.0) > 0.001:
            sr_mod = int(round(SR * speed))
            pitch_chain = f"asetrate={sr_mod},aresample={SR}"
        else:
            pitch_chain = f"aresample={SR}"
        filter_parts.append(
            f"[{idx}:a]{pitch_chain},aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"volume={vol:.3f},adelay={delay_ms}|{delay_ms}[s{idx}]"
        )
        mix_labels.append(f"[s{idx}]")

    n_mix = len(mix_labels)
    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={n_mix}:duration=first:dropout_transition=0:normalize=0,"
        # Final broadcast mastering chain: clean sub-30Hz rolloff, soft limiter, -14 LUFS social ad standard
        f"highpass=f=28,"
        f"alimiter=limit=0.92:attack=2:release=45,"
        f"loudnorm=I=-14:TP=-1.0:LRA=9,"
        f"atrim=0:{DURATION:.3f},"
        f"afade=t=out:st={DURATION - 0.55:.3f}:d=0.55[master]"
    )

    master_wav = os.path.join(BUILD, 'master_audio.wav')
    master_aac = os.path.join(BUILD, 'master_audio.m4a')
    filter_script = os.path.join(BUILD, 'audio_filter.txt')
    with open(filter_script, 'w', encoding='utf-8') as f:
        f.write(';\n'.join(filter_parts))

    print(f"Mixing background bed + {len(cues)} frame-locked SFX cues and mastering to -14 LUFS...")
    run([
        'ffmpeg', '-y', '-loglevel', 'error',
        *inputs,
        '-/filter_complex', filter_script,
        '-map', '[master]',
        '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', master_wav
    ])
    run([
        'ffmpeg', '-y', '-loglevel', 'error',
        '-i', master_wav,
        '-c:a', 'aac', '-b:a', '256k', '-ar', str(SR), '-ac', '2', master_aac
    ])

    # Print verification stats
    p = subprocess.run(
        ['ffmpeg', '-i', master_wav, '-af', 'volumedetect', '-f', 'null', '-'],
        capture_output=True, text=True
    )
    for line in p.stderr.splitlines():
        if 'mean_volume' in line or 'max_volume' in line or 'Duration' in line:
            print(' ', line.strip())
    print("Master audio ready:", master_aac)


if __name__ == '__main__':
    main()
