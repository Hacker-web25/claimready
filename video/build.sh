set -e
P=slides/png; S=scenes; R=raw
ENC="-c:v libx264 -crf 18 -preset veryfast -pix_fmt yuv420p -r 30"
A=$(ls $R/a_check/*.webm); B=$(ls $R/b_fix/*.webm); C=$(ls $R/c_risk/*.webm)
mkdir -p $S

still () { # name png duration extra_filter
  ffmpeg -v error -framerate 30 -i $P/$2.png \
    -vf "format=yuv420p,loop=-1:1,trim=duration=$3${4:+,$4}" $ENC "$S/$1.tmp.mp4" -y
  mv "$S/$1.tmp.mp4" "$S/$1.mp4"
}
clip () { # name src offset duration caption
  ffmpeg -v error -ss $3 -i "$2" -i $P/$5.png -t $4 \
    -filter_complex "[0:v]scale=1920:1080,fps=30[v];[v][1:v]overlay=0:0,format=yuv420p" \
    $ENC "$S/$1.tmp.mp4" -y
  mv "$S/$1.tmp.mp4" "$S/$1.mp4"
}

still 01_cover      cover       2.0  "fade=t=in:st=0:d=0.6"
still 02_problem    problem    12.0
clip  03_check      "$A"       0.0  20.3  cap_check
still 04_validation validation 13.0
still 05_roadmap    roadmap    14.0
clip  06_fix        "$B"       5.06 14.0  cap_fix
still 07_whynow     why-now    15.0
still 08_model      model      14.0
still 09_competition competition 12.0
clip  10_risk       "$C"       1.45 11.4  cap_risk
still 11_close      close      14.0 "fade=t=out:st=13.2:d=0.8"

ls $S/*.mp4 | sort | sed 's|^|file |' > $S/list.txt
ffmpeg -v error -f concat -safe 0 -i $S/list.txt -c copy claimready-pitch.tmp.mp4 -y
mv claimready-pitch.tmp.mp4 claimready-pitch.mp4
