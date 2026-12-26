set -eu
(cd Source && python -B mp/assemble.py)
cp Source/mp/Pikes-Peak-Residen3d{,-R32,-R33}.html .
sha256sum Pikes-Peak-Residen3d{,-R32,-R33}.html >SHA256.txt
wc -c Pikes-Peak-Residen3d{,-R32,-R33}.html
node --check Source/mp/debug.js
node --check Source/mp/debug33.js
