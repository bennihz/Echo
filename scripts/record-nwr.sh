#!/bin/zsh
# Record one nonword stimulus (PRD §8.1: a person records them; TTS did not pass /nwr).
#
#   zsh scripts/record-nwr.sh nwr1          record a take, play it back, score it with /nwr
#   zsh scripts/record-nwr.sh nwr1 keep     install the latest take as public/audio/stimuli/nwr/nwr1.mp3
#   zsh scripts/record-nwr.sh mics          list microphones
#   zsh scripts/record-nwr.sh answer        /stage: Emir's (wrong) answer, e.g. "tubiku" for "tunabiku"
#   zsh scripts/record-nwr.sh answer keep   install it as public/audio/stage/answer-tubiku.mp3
#
# Env: MIC="<device name>" (default "MacBook Pro Microphone"), IN=<file> to use an existing recording
# (e.g. a Voice Memo) instead of the microphone, SCORING_URL (default http://localhost:8000).
set -e
REPO=${0:A:h:h}
TAKES=${TMPDIR:-/tmp}/echo-nwr-takes
mkdir -p $TAKES
id=$1
if [[ $id == mics ]]; then
  ffmpeg -hide_banner -f avfoundation -list_devices true -i "" 2>&1 | sed -n '/audio devices/,$p' | sed 's/.*\] //' | grep -v "^Error"
  exit 0
fi
[[ $id == nwr[0-8] || $id == answer ]] || { echo "usage: zsh scripts/record-nwr.sh nwr0..nwr8|answer [keep] | mics"; exit 1; }
# For "answer" the take is scored against the stage item's target (it should come out "incorrect").
read word phones syll dest < <(python3 -c "
import json, re
stage = json.load(open('$REPO/content/stage.json'))
iid = stage['heroItem'] if '$id' == 'answer' else '$id'
i = {x['id']: x for x in json.load(open('$REPO/content/items.json'))['nwr']}[iid]
out, cur = [], ''
for p in i['phones']:
    cur += p
    if p in 'aeiou': out.append(cur); cur = ''
if '$id' == 'answer':
    said = re.sub('[^a-z]', '', stage['answer']['text'].lower())
    print(said, ' '.join(i['phones']).replace(' ', '_'), said, 'public' + stage['answer']['file'])
else:
    print(i['text'], ' '.join(i['phones']).replace(' ', '_'), '-'.join(out), 'public/audio/stimuli/nwr/$id.mp3')")
phones=${phones//_/ }

if [[ $2 == keep ]]; then
  [[ -f $TAKES/$id.mp3 ]] || { echo "no take for $id yet: run without 'keep' first"; exit 1; }
  mkdir -p ${REPO}/${dest:h}
  cp $TAKES/$id.mp3 $REPO/$dest
  # A human take replaces a TTS clip: drop its cache entry so scripts/tts.ts never overwrites it.
  python3 -c "
import json; f='$REPO/content/tts-cache.json'; c=json.load(open(f)); k='${dest#public/audio/}'.removesuffix('.mp3')
if c['clips'].pop(k, None) is not None: open(f,'w').write(json.dumps(c, indent=2, ensure_ascii=False) + '\\n')"
  echo "installed $id ($word) -> $dest. Then: pnpm build, restart pnpm start."
  exit 0
fi

if [[ -z $IN ]]; then
  mic=${MIC:-MacBook Pro Microphone}
  if [[ $id == answer ]]; then
    echo "\n  Say like a 4-year-old:  ${(U)word}   (the middle syllable of the real word is missing)\n  mic: $mic\n"
  else
    echo "\n  Say:  ${(U)word}   ($syll)   even stress, ~4 syllables per second, falling tone\n  mic: $mic\n"
  fi
  for n in 3 2 1; do print -n "$n… "; sleep 0.7; done
  echo "SPEAK"
  ffmpeg -v error -y -f avfoundation -i ":$mic" -t 2.5 -ac 1 -ar 44100 $TAKES/raw.wav || { echo "\nrecording failed: check the mic name (zsh scripts/record-nwr.sh mics) and the terminal's microphone permission"; exit 1; }
  IN=$TAKES/raw.wav
fi

# Trim silence at both ends, normalise loudness, 150 ms lead-in so the first consonant is never clipped.
ffmpeg -v fatal -y -i $IN -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1,areverse,asetpts=N/SR/TB,loudnorm=I=-18:TP=-2,aresample=44100,adelay=150" -ac 1 -ar 44100 -b:a 128k $TAKES/$id.mp3
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $TAKES/$id.mp3)
peak=$(ffmpeg -hide_banner -i $IN -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(.*\) dB/\1/p')
[[ ${peak%.*} -lt -30 ]] && echo "  warning: very quiet input (peak $peak dB): wrong mic, or muted?"
afplay $TAKES/$id.mp3 || true

if r=$(curl -s -m 10 -F "audio=@$TAKES/$id.mp3;type=audio/mpeg" --form-string "target=$phones" ${SCORING_URL:-http://localhost:8000}/nwr); then
  echo "$r" | python3 -c "import json,sys; r=json.load(sys.stdin); print(f\"  $id: ${dur:0:4}s · heard [{' '.join(r['recognized'])}] · ppc {r['ppc']} · {'suggest correct' if r['suggestedCorrect'] else 'suggest incorrect'}\")"
else
  echo "  $id: ${dur:0:4}s · /nwr not reachable (start the scoring service for the check; the take is still saved)"
fi
echo "  happy? → zsh scripts/record-nwr.sh $id keep     (otherwise run it again)"
