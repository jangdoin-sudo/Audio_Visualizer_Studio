# Vertex AI Studio Frontend App with Node.js Backend

This repository contains a frontend and a Node.js backend, designed to run together.
The backend acts as a proxy, handling Google Cloud API calls.

This project is intended for demonstration and prototyping purposes only.
It is not intended for use in a production environment.

## Prerequisites

To run this application locally, you need:

*   **[Google Cloud SDK / gcloud CLI](https://cloud.google.com/sdk/docs/install)**: Follow the instructions to install the SDK.

*   **gcloud Initialization**:
    *   Initialize the gcloud CLI:
        ```bash
        gcloud init
        ```
    *   Authenticate for Application Default Credentials (needed to call Google Cloud APIs):
        ```bash
        gcloud auth application-default login
        ```

*   **Node.js and npm**: Ensure you have Node.js and its package manager, `npm`, installed on your machine.

## Project Structure

The project is organized into two main directories:

*   `frontend/`: Contains the Frontend application code.
*   `backend/`: Contains the Node.js/Express server code to proxy Google Cloud API calls.

## Backend Environment Variables

The `backend/.env.local` file is automatically generated when you download this application.
It contains essential Google Cloud environment variables pre-configured based on your project settings at the time of download.

The variables set in `backend/.env.local` are:
*   `API_BACKEND_PORT`: The port the backend API server listens on (e.g., `5000`).
*   `API_PAYLOAD_MAX_SIZE`: The maximum size of the request payload accepted by the backend server (e.g., `5mb`).
*   `GOOGLE_CLOUD_LOCATION`: The Google Cloud region associated with your project.
*   `GOOGLE_CLOUD_PROJECT`: Your Google Cloud Project ID.

**Note:** These variables are automatically populated during the download process.
You can modify the values in `backend/.env.local` if you need to change them.

## Installation and Running the App

To install dependencies and run your Google Cloud Vertex AI Studio App locally, execute the following command:

```bash
npm install && npm run dev
```

## MP4 Video Export

Use the **내보내기 (MP4)** button to choose an output resolution, filename, and save location, then render the complete audio timeline. The progress dialog reports rendering and encoding progress.

MP4 export requires a recent desktop version of Chrome or Edge with WebCodecs and the File System Access API. Video encoding requests hardware acceleration and retries with software encoding if hardware initialization fails. Keep the browser tab open until the file has been finalized.

Use **연속작업** beside the MP4 export button to queue multiple album tracks. Enter each artist and title, attach its audio file and optional LRC/SRT lyrics, choose one output folder, and start sequential rendering. Each track uses the current visualizer layout and resolution and is saved as a separate MP4 named `Artist - Title.mp4`; existing files are not overwritten. If a track fails or the queue is cancelled, already completed MP4 files remain in the selected folder.

The spectrum visualizer's **스타일/효과** controls include sensitivity and motion smoothing sliders, along with circular, wave, mirrored, center-mirrored, segmented LED, dot-matrix, and gradient twin-bar styles. Selecting **Three.js 3D 이퀄라이저 / 파티클** enables an optional WebGL renderer with circular or perspective-grid EQ bars, audio-reactive energy rings, and particles. Choose a visual preset, particle density, and low/balanced/high rendering quality in the same panel. The existing Canvas visualizer remains the default and is not replaced. Three.js settings are included in theme exports.

The background layer also offers **Three.js 3D 시네마틱 배경**, with COSMIC NEBULA and AURORA DREAM presets. Both combine a shader backdrop with depth-separated particles and up to three drifting volumetric smoke layers. COSMIC NEBULA's smoke streams cross at different speeds, while AURORA DREAM layers offset wave curtains. Choose a global color palette (cinematic neon, arctic blue, ember, emerald, or monochrome), smoke-layer count, brightness, particle density, motion, audio sensitivity, camera movement, foreground contrast, and low/balanced/high render quality. Existing projects that reference retired 3D presets fall back to COSMIC NEBULA; all original Canvas background modes remain available.

The 3D renderer uses the existing audio frequency data in preview and the exporter's timestamp-based FFT analysis for MP4 output. Background, ring, and particle motion is calculated from the requested frame time, rather than accumulated from wall-clock frame deltas. WebGL must be available for 3D MP4 export; if it is unavailable during preview, the spectrum falls back to 2D bars and displays a notification.
