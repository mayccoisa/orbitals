#!/bin/bash
# A/B da entrada: A = main.js direto, B = main/fork/entrada.js. Trace sem sonda no main.
P=$1; R=$2; N=$3; rm -rf $P/abE; mkdir -p $P/abE
for i in $(seq 1 $N); do
  for v in A B; do
    if [ $v = A ]; then sed -i 's|"main": "main/fork/entrada.js",|"main": "main.js",|' package.json; else sed -i 's|"main": "main.js",|"main": "main/fork/entrada.js",|' package.json; fi
    node $P/rodar-amplo.mjs "$R" $P/abE/$v-$i trace 1 > /dev/null 2>&1
    echo "$v $(node $P/gpu-linha.cjs $P/abE/$v-$i/trace-0/trace.json 2>&1 | cut -d'|' -f2-)"
  done
done
sed -i 's|"main": "main.js",|"main": "main/fork/entrada.js",|' package.json
