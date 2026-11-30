# How loud the duel's hit sounds are beside the bursts they land with, from a rendering made by tools/hear.mjs
# (shots/work/hits.wav: each thing at an even second, as tools/hits-level.sh has them). In the half second after each:
# how loud it is in all, how loud above 3 kHz (where a hit is bright), and its highest point (over 0 dB is clipped).
import subprocess, sys, numpy as np
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
names = [(0, 'the meadow alone'), (2, 'small burst alone'), (4, 'small burst + your hit (16 damage)'), (6, 'big burst alone'), (8, 'big burst + your hit (36)'), (10, 'your hit alone (16)'), (12, 'three frost ticks'), (14, 'you are struck'), (16, 'a ward stops it')]
for s, name in names:
    seg = x[s * 48000: s * 48000 + 24000]
    if len(seg) < 24000: continue
    sp = np.abs(np.fft.rfft(seg)) ** 2; fr = np.fft.rfftfreq(len(seg), 1 / 48000)
    db = lambda v: 10 * np.log10(v / len(seg) ** 2 * 2 + 1e-12)
    print(f"{name:36s} all {db(sp.sum()):6.1f} dB   above 3 kHz {db(sp[fr > 3000].sum()):6.1f} dB   highest {20 * np.log10(np.abs(x[s * 48000:(s + 2) * 48000]).max() + 1e-9):5.1f} dB")
