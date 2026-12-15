# SANKET

## Windows
Install Node.js LTS. For captions also install Git, CMake and Visual Studio Build Tools ("Desktop development with C++").
Run: `npm install`, then `npm run dev`. Check: `npm run build`.
Code: `src/main.tsx` (shell, pages), `src/AAC.tsx` (board), `src/style.css` (design).
Privacy: custom phrases stay in this browser's localStorage. Some browser voices are online services.
Limits: not an interpreter or emergency service. No sign recognition or real NSL lessons. One small automated test (`npm test`).
Offline/installable: `npm run build`, then `npm run preview` (captions need `npm run dev`).
Manual QA: add/edit/delete a phrase and reload; speak and stop; keyboard only; 360px width; rejects empty phrases.

## Deploy the UI to Vercel
Import this project into Vercel, or run `npx vercel` from the project folder and then `npx vercel --prod`. The included `vercel.json` builds with `npm run build`, serves `dist`, and routes app pages such as `/sign` back to the SPA entry point. Live captions are intentionally unavailable in this UI-only deployment until a transcription backend is configured.

## Captions setup (whisper.cpp; needs Git, CMake and a C++ compiler)
    git clone https://github.com/ggml-org/whisper.cpp
    cd whisper.cpp
    cmake -B build
    cmake --build build -j --config Release
Download the multilingual model: `models\download-ggml-model.cmd base` (Windows) or `sh ./models/download-ggml-model.sh base` (macOS/Linux).
Start it: `build\bin\Release\whisper-server.exe -m models\ggml-base.bin` (Windows) or `./build/bin/whisper-server -m models/ggml-base.bin`.
Keep `whisper-server` running in its terminal while using captions. In a second terminal, run `npm run dev` in the SANKET folder and open the local address it prints. The captions page checks the local service and shows whether it is ready. This setup is per computer; each computer using local captions needs the server and model. The proxy works only with the dev server.

## Measure before claiming
Read the same 5 Nepali and 5 English sentences with `base`, then `small`. Note wrong words and seconds of delay.
Known limits: 6-second pieces can cut words; very quiet speech is skipped.
