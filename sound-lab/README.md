# PlayAlong Sound Lab

Standalone experiment, 25 December 2026. Serve this directory on HTTPS or localhost.
The browser runs WebAssembly in an AudioWorklet. There is no account, preset service,
microphone access, audio upload or connection to the Arranger.

## Upstream and changes

GPL-3.0-or-later. See COPYING. Portions Copyright 2013–2019 Matt Tytel.
Scalar adaptations in build.py of the following routines in the public
[upstream repository](https://github.com/mtytel/vital):

* [bendPhase and interpolateMultipleBuffers](https://github.com/mtytel/vital/blob/main/src/synthesis/producers/synth_oscillator.cpp)
* [getCatmullInterpolationMatrix](https://github.com/mtytel/vital/blob/main/src/synthesis/framework/poly_utils.h)
* [DigitalSvf::tickBasic](https://github.com/mtytel/vital/blob/main/src/synthesis/filters/digital_svf.cpp)

Changes include normalized phase, scalar float math in place of processor-specific
SIMD, two guarded frames, low-pass blend, and direct WebAssembly generation.
No upstream desktop UI, binary, factory content, preset parser or complete voice
engine is included. The four patches, scheduling, envelopes, stereo unison and room
are browser-specific. This is an independent prototype.

## Build and test

From this directory run `python3 build.py` to regenerate pad.wasm, then
`node audition.cjs` for a render smoke test. No package installation needed.
The test exercises the actual worklet processor with a simulated block clock at
44.1 and 48 kHz. The browser adds reverb and limiting. Test on target hardware
before relying on latency or CPU headroom. The render assumes 128-frame blocks.
