#!/usr/bin/env bash
# Renders the duel's hit sounds beside the bursts they land with, and says how loud each is (tools/hits-level.py).
#   CHROME=<chromium> bash tools/hits-level.sh        (dist/ served at http://127.0.0.1:5550/)
cd "$(dirname "$0")/.." || exit 1
node tools/hear.mjs --name hits --seconds 18 --query "fight" --each "const L=window.lab,D=L.duel; D.mind.asleep=true; window.__f=(window.__f||0)+1; const f=window.__f, c=(n,w,o)=>{ if(f===n) L.sound.cue(w,o); }, B={p:D.foe.feet,big:0.2,water:false,level:0.6}; c(120,'fireBurst',B); c(240,'fireBurst',B); c(240,'hit',{hard:0.4}); c(360,'fireBurst',{...B,big:1}); c(480,'fireBurst',{...B,big:1}); c(480,'hit',{hard:0.9}); c(600,'hit',{hard:0.4}); c(720,'hitSoft',{}); c(738,'hitSoft',{}); c(756,'hitSoft',{}); c(840,'struck',{hard:0.5}); c(960,'blocked',{});" > /dev/null 2>&1
python -I tools/hits-level.py shots/work/hits.wav
