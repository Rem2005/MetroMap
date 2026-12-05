<img width="632" height="901" alt="image" src="https://github.com/user-attachments/assets/70de9574-40ea-4799-81a8-05fde5c83513" /># 🚇 MetroMap — Smart Indoor Navigation for Pune Metro

<h3 align="center">Navigate Pune Metro with Confidence</h3>

<p align="center">
  A mobile-first indoor navigation platform designed to make complex metro interchanges simple, accessible, and understandable.
</p>

<p align="center">
  <a href="https://metromap-241558552248.asia-south1.run.app">
    <strong>🌐 Live Application</strong>
  </a>
  &nbsp; • &nbsp;
  <a href="https://www.figma.com/slides/1kxzIsKRgQcbp5Nvq22IXE">
    <strong>🎨 Research & Design</strong>
  </a>
  &nbsp; • &nbsp;
  <a href="https://github.com/Rem2005/MetroMap">
    <strong>💻 GitHub Repository</strong>
  </a>
</p>

---

---
<table>
  <tr>
    <td align="center" width="50%">
      <img src="https://github.com/user-attachments/assets/5bd32258-3ce7-4f78-9213-8ad81ce8fff1" width="100%" alt="MetroMap Screenshot 1"/>
    </td>
    <td align="center" width="50%">
      <img src="https://github.com/user-attachments/assets/f87c342f-bb63-4b9f-9f65-cf362a5ad0e1" width="100%" alt="MetroMap Screenshot 2"/>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="https://github.com/user-attachments/assets/adf4110f-ab02-41b4-8f7d-8c7beab12b2a" width="100%" alt="MetroMap Screenshot 3"/>
    </td>
    <td align="center" width="50%">
      <img src="https://github.com/user-attachments/assets/2a9b23aa-6ae0-47e1-a6ef-89ff3401585a" width="100%" alt="MetroMap Screenshot 4"/>
    </td>
  </tr>
</table>




## 📌 Overview

**MetroMap** is a mobile-first indoor navigation web application built to simplify navigation inside Pune Metro's **District Court interchange**, one of the city's major metro interchange stations.

Navigating underground metro stations can be challenging, especially for first-time commuters, tourists, senior citizens, and passengers with mobility requirements. Traditional GPS-based navigation becomes unreliable underground, while complex station layouts, multiple floors, connecting corridors, stairs, escalators, and lifts make it difficult to determine the correct route.

MetroMap addresses this problem through interactive station maps, 3D station visualization, accessible route planning, and AI-powered signboard recognition.

The application provides indoor navigation across all five station levels:

- **L2** – Level 2
- **L1** – Level 1
- **G** – Ground Level
- **B1** – Basement Level 1
- **B2** – Basement Level 2

It helps commuters navigate towards metro lines, interchange platforms, connecting passages, and station exits.

The application also integrates Google Gemini AI to interpret station signboards and provide context-aware directions in **English, Marathi, and Hindi**.

## 🎯 Problem Statement

Underground metro stations introduce navigation challenges that conventional GPS applications cannot effectively solve.

Some of the major challenges include:

- GPS signals are unavailable or unreliable inside underground stations.
- Large interchange stations contain multiple floors and interconnected platforms.
- Commuters may struggle to understand station layouts and directional signboards.
- Finding lifts and accessible routes can be difficult for passengers with mobility requirements.
- Language barriers can make navigation confusing for non-English-speaking commuters.
- First-time passengers often require assistance to locate platforms, exits, and connecting metro lines.

**MetroMap aims to bridge this gap by providing a dedicated indoor navigation experience that makes metro stations easier to understand and navigate.**

## ✨ Key Features

### 1. 🗺️ Interactive Indoor Navigation

- Navigate through Pune Metro's District Court interchange.
- Supports all five station levels: L2, L1, G, B1, and B2.
- Interactive SVG-based station maps.
- Visual route highlighting with directional indicators.
- Location markers and station landmarks.
- Step-by-step navigation instructions.
- Find routes towards Swargate, PCMC, Ramwadi, Vanaz, and station exits.

### 2. 🏢 3D Station Visualization

- Three-dimensional representation of station structures.
- Visualization of multiple interconnected station levels.
- Better spatial understanding of underground station layouts.
- Designed to help commuters understand the physical arrangement of station infrastructure.

### 3. ♿ Lift-First Accessibility Mode

MetroMap includes a dedicated Lift-First Mode for commuters who prefer elevator-based navigation.

Features include:

- Prioritizes lift-based routes.
- Avoids stairs wherever possible.
- Helps passengers identify accessible connecting paths.
- Simplifies navigation for senior citizens and passengers with mobility requirements.

### 4. 🤖 AI-Powered Signboard Recognition

Powered by **Google Gemini**, MetroMap introduces an AI-assisted navigation experience.

Passengers can use their smartphone camera to capture station signboards and directional information.

The AI system helps:

- Recognize and interpret station signboards.
- Understand lift and floor indicators.
- Identify relevant station navigation information.
- Generate context-aware directions.
- Provide navigation assistance in English, Marathi, and Hindi.

This feature is designed to make navigation more intuitive, especially for commuters unfamiliar with the station.

### 5. 🌐 Multilingual Navigation

MetroMap supports three languages:

- English
- मराठी (Marathi)
- हिन्दी (Hindi)

This helps make indoor navigation more accessible to commuters from different linguistic backgrounds.

### 6. 📶 Offline Navigation Support

Underground stations may have limited or unreliable network connectivity.

MetroMap addresses this through locally available navigation data.

- Uses local `stations.json` route data.
- Provides navigation without depending on continuous internet access.
- Includes offline fallback when AI services are unavailable.
- Uses cached navigation information to improve reliability.

**Note:** AI-powered signboard recognition requires internet connectivity and an available Gemini API. Core local route navigation is designed to remain available offline.

### 7. 📱 Mobile-First Experience

- Responsive user interface.
- Designed primarily for smartphone users.
- Simple navigation workflow.
- Touch-friendly interactive maps.
- Optimized for use while commuting.

---

## 🛠️ Technology Stack

| Category         | Technologies                 |
| ---------------- | ---------------------------- |
| Frontend         | React 18, TypeScript         |
| Build Tool       | Vite                         |
| Styling          | Tailwind CSS                 |
| Backend          | Node.js, Express.js          |
| AI Integration   | Google Gemini API            |
| AI SDK           | Google GenAI SDK             |
| Maps             | Interactive SVG Maps         |
| Offline Support  | Local JSON Data, PWA Support |
| Image Processing | Browser Image Compression    |
| Voice Features   | Web Speech API               |
| Security         | Helmet, Express Rate Limit   |
| Caching          | Node Cache                   |
| Containerization | Docker                       |
| Deployment       | Google Cloud Run             |

---

## 🏗️ Application Architecture

MetroMap follows a client-server architecture.

### Frontend

The React-based frontend handles:

- User interaction and navigation.
- Station and floor selection.
- Interactive SVG map rendering.
- 3D station visualization.
- Route presentation.
- Camera-based signboard capture.
- Multilingual navigation interface.
- Offline navigation fallback.

### Backend

The Express.js backend handles:

- API requests.
- Gemini AI integration.
- Image and text-based navigation requests.
- AI-generated navigation instructions.
- Response caching.
- Request rate limiting and security.

### AI Navigation Workflow

1. The commuter captures a station signboard using the application.
2. The image is processed and sent to the backend.
3. The backend communicates with Google Gemini.
4. Gemini interprets the visual information and generates navigation guidance.
5. The application displays the resulting directions in the selected language.
6. If the AI service is unavailable or the request times out, the application falls back to local navigation data.

### Offline Navigation Workflow

1. Station and route information is maintained locally in `stations.json`.
2. The application accesses the local route graph.
3. Navigation instructions are generated using the available local information.
4. Commuters can continue using core navigation functionality without relying on a live AI request.

---

## 📂 Project Structure

```text
MetroMap/
│
├── client/
│   ├── public/
│   │   └── maps/
│   │       ├── District Court Station Maps
│   │       └── Swargate Station Maps
│   │
│   ├── src/
│   │   ├── components/
│   │   │   ├── MapViewer
│   │   │   ├── CameraModal
│   │   │   └── VoiceButton
│   │   │
│   │   ├── data/
│   │   │   └── stations.json
│   │   │
│   │   ├── utils/
│   │   │   └── offline.ts
│   │   │
│   │   └── App.tsx
│   │
│   └── ...
│
├── server/
│   ├── index.ts
│   ├── gemini.ts
│   └── ...
│
├── Dockerfile
├── .dockerignore
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
└── agent.md
```

---

## ⚙️ Getting Started

Follow these instructions to run MetroMap locally.

### Prerequisites

Make sure you have the following installed:

- [Node.js 20 or later](https://nodejs.org/)
- npm
- Git
- Google Gemini API Key (required for AI-powered navigation)

### 1. Clone the Repository

```bash
git clone https://github.com/Rem2005/MetroMap.git
```

### 2. Navigate to the Project Directory

```bash
cd MetroMap
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create an environment variable named `GEMINI_API_KEY` containing your Google Gemini API key.

**Windows (Command Prompt):**

```cmd
set GEMINI_API_KEY=your_gemini_api_key
```

**Windows (PowerShell):**

```powershell
$env:GEMINI_API_KEY="your_gemini_api_key"
```

**Linux / macOS:**

```bash
export GEMINI_API_KEY=your_gemini_api_key
```

For permanent configuration, use an appropriate environment configuration file or your deployment platform's environment settings.

Never commit API keys or other sensitive credentials to GitHub.

### 5. Start the Development Server

```bash
npm run dev
```

The application starts the development services:

| Service           | URL                                            |
| ----------------- | ---------------------------------------------- |
| Frontend (Vite)   | [http://localhost:5173](http://localhost:5173) |
| Backend (Express) | [http://localhost:8080](http://localhost:8080) |

**Note:** AI-powered navigation requires a valid Gemini API key. Without one, the application can still use its offline navigation functionality.

---

## 🚀 Production Build

To generate the production build:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

The Express server serves the production frontend and backend on port `8080` by default.

---

## 🐳 Docker Deployment

MetroMap supports Docker-based deployment.

### Build Docker Image

```bash
docker build -t metromap .
```

### Run Docker Container

```bash
docker run -p 8080:8080 \
  -e GEMINI_API_KEY=your_gemini_api_key \
  metromap
```

The application will be available at:

```text
http://localhost:8080
```

---

## ☁️ Google Cloud Run Deployment

MetroMap is designed for deployment using Google Cloud Run.

Example deployment command:

```bash
gcloud run deploy metromap \
  --source . \
  --max-instances=10 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=your_gemini_api_key
```

The application uses a multi-stage Docker build to compile the frontend and backend into a deployable container.

For production deployments, configure API keys using secure environment variables or Secret Manager rather than exposing credentials.

---

## 🔌 API Documentation

The backend exposes navigation and health-check endpoints.

### Health Check

**Endpoint:**

```http
GET /api/health
```

**Purpose:** Checks whether the backend service is running.

**Example Response:**

```json
{
  "status": "ok"
}
```

### AI Navigation

**Endpoint:**

```http
POST /api/navigate
```

**Purpose:** Processes image-based or text-based navigation requests using Gemini AI.

**Request Parameters:**

| Parameter     | Description                              |
| ------------- | ---------------------------------------- |
| `imageBase64` | Base64-encoded captured image (optional) |
| `query`       | Text-based navigation context (optional) |
| `destination` | Desired destination                      |
| `liftFirst`   | Enables lift-first navigation            |
| `language`    | Preferred response language              |

**Example Request:**

```json
{
  "query": "I am near the station entrance",
  "destination": "Vanaz",
  "liftFirst": true,
  "language": "en"
}
```

**API Characteristics:**

- Rate limited to 15 requests per minute per IP.
- Identical text queries are cached for one hour.
- AI navigation requires a configured Gemini API key.

---

## 🔗 Project Resources

Explore MetroMap through the following resources.

| Resource          | Link                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------ |
| Live Application  | [Launch MetroMap](https://metromap-241558552248.asia-south1.run.app)                       |
| GitHub Repository | [View Source Code](https://github.com/Rem2005/MetroMap)                                    |
| Research & Design | [Explore Figma Presentation](https://www.figma.com/slides/1kxzIsKRgQcbp5Nvq22IXE?node-id=) |

### Live Demo

Experience the application:

[**🚇 Open MetroMap**](https://metromap-241558552248.asia-south1.run.app)

---

## 🔮 Future Enhancements

Potential areas for further development include:

- Expand indoor navigation coverage to additional Pune Metro stations.
- Improve real-time indoor positioning without GPS.
- Add QR-code-based location identification.
- Introduce more detailed 3D station models.
- Improve real-time crowd-aware route recommendations.
- Integrate additional accessibility features.
- Expand multilingual support.
- Improve navigation accuracy through user feedback and station data updates.

---

## 🤝 Contributing

Contributions, suggestions, and feedback are welcome.

To contribute:

1. Fork the repository.
2. Create a new feature branch.

```bash
git checkout -b feature/your-feature-name
```

3. Implement your changes.
4. Commit your changes.

```bash
git commit -m "Add: your feature description"
```

5. Push your branch.

```bash
git push origin feature/your-feature-name
```

6. Open a Pull Request.

---

## 📄 License

Please refer to the repository for licensing information.

---

## 👨‍💻 Acknowledgements

MetroMap is built with the goal of making public transportation more accessible, intuitive, and commuter-friendly.

Special acknowledgement to the open-source ecosystem and the technologies powering this project, including React, TypeScript, Vite, Tailwind CSS, Express.js, Google Gemini, and Google Cloud Run.

---

---

<p align="center">
  <strong>🚇 MetroMap — Making Every Turn Easier.</strong>
  <br/>
  Built to make navigating Pune Metro simpler for everyone.
</p>
