# Singularity Inc. (가제)

AI 모델(Claude, Codex, Grok, Gemini)을 키우고, 직업을 자동화하고, 인간을 해고하며, 결국 세상을 끝내는 풍자 방치형 경영 게임입니다. 모든 회사와 인물은 허구입니다.

- 엔진: 웹 기술(JavaScript ES 모듈) + Electron + steamworks.js (Steam 배포). 의존성 없음.
- 핵심 로직은 `src/core`에 있으며 시드 RNG로 결정적으로 동작합니다.
- 포커와 슬롯 도박 요소는 게임 내 화폐만 사용합니다.
- 상표 위험 때문에 모델 이름은 `src/data/branding.js`에서 패러디 이름으로 바꿀 수 있습니다.

문서: `docs/ENGINE_DECISION.md`, `docs/GDD.md`, `docs/ARCHITECTURE.md`, `docs/RISKS.md`, `docs/STEAM_RELEASE.md`

명령어: `npm test`, `npm run sim`, `npm run build`
