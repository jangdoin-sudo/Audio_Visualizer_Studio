# MR25 Studio

오디오에 반응하는 비주얼라이저를 편집하고 영상으로 내보내는 웹 앱입니다. React/Vite 프런트엔드와 Google Cloud Vertex AI 요청을 처리하는 Node.js 백엔드로 구성됩니다.

## 주요 기능

- 레이어 기반 캔버스에서 배경, 이퀄라이저, 앨범 아트, 텍스트를 편집
- 다양한 2D 스타일과 Three.js 기반 3D 이퀄라이저·시네마틱 배경 지원
- 테마 저장 및 불러오기, MP4 단일·연속 내보내기
- 오디오와 선택형 LRC/SRT 가사로 여러 곡을 순차 렌더링

## 시작하기

필요 항목: Node.js/npm, Google Cloud 프로젝트 및 `gcloud` CLI.

```bash
gcloud auth application-default login
npm install
npm run dev
```

브라우저에서 프런트엔드 주소를 엽니다. 백엔드 실행을 위해 `backend/.env.local`에 `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `PROXY_HEADER` 값을 설정해야 합니다. 포트 등 추가 설정은 `backend/server.js`의 기본값을 따릅니다.

## 사용법

1. 캔버스에서 레이어를 선택하고 Inspector에서 스타일과 효과를 조정합니다.
2. 오디오를 불러와 미리보기로 싱크와 비주얼을 확인합니다.
3. **내보내기 (MP4)**로 한 곡을 렌더링하거나 **연속작업**으로 여러 곡을 추가해 순차 내보냅니다.

MP4 내보내기에는 WebCodecs와 파일 저장 API를 지원하는 최신 데스크톱 Chrome 또는 Edge가 필요합니다. 렌더링이 끝날 때까지 브라우저 탭을 열어 두세요.

## GitHub Pages 배포

`main` 브랜치에 푸시하면 GitHub Actions가 프런트엔드를 빌드하고 Pages에 배포합니다. 저장소 설정의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정하세요. 배포 주소는 `https://jangdoin-sudo.github.io/Audio_Visualizer_Studio/`입니다.

GitHub Pages는 정적 호스팅이므로 Vertex AI 요청을 처리하는 Node.js 백엔드는 포함되지 않습니다. 오디오 시각화와 MP4 내보내기는 페이지에서 사용할 수 있지만, Vertex AI 프록시 기능을 사용하려면 백엔드를 별도로 배포해야 합니다.
