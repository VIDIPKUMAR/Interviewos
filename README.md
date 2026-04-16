# 🚀 InterviewOS

**AI-powered interview simulation platform.** Upload your resume → get personalized questions → respond by voice or text → receive honest hire/no-hire feedback.

---

## ✨ Phase 1 Features

| Feature | Status |
|---------|--------|
| Resume upload (PDF / DOCX / TXT) | ✅ |
| Resume text paste + demo mode | ✅ |
| AI-powered deep resume parsing | ✅ Claude AI |
| Personalized question generation | ✅ Claude AI |
| 5 Interviewer Archetypes | ✅ |
| Company targeting (Google, Amazon…) | ✅ |
| Voice recording + waveform visualizer | ✅ |
| Text answer fallback | ✅ |
| AI answer evaluation (5 dimensions) | ✅ Claude AI |
| Filler word detection | ✅ |
| Hire / No-Hire signal per answer | ✅ |
| Full session scorecard | ✅ Claude AI |
| Dark-mode OS-aesthetic UI | ✅ |

---

## 🏗️ Architecture

```
interviewos/
├── backend/                    # Python Flask API (port 5000)
│   ├── app.py                  # Entry point
│   ├── routes/
│   │   ├── auth.py             # /api/v1/auth/*
│   │   ├── resumes.py          # /api/v1/resumes/*
│   │   ├── interviews.py       # /api/v1/interviews/*
│   │   ├── questions.py        # /api/v1/questions/*
│   │   └── evaluation.py       # /api/v1/evaluation/*
│   └── services/
│       ├── resume_parser.py    # PDF/DOCX extraction + Claude analysis
│       ├── question_generator.py # Personalized Q generation per archetype
│       └── evaluator.py        # Answer scoring + session scorecard
│
└── frontend/                   # Next.js 14 TypeScript (port 3000)
    └── src/
        ├── pages/
        │   ├── index.tsx       # Marketing landing page
        │   └── app.tsx         # App: upload→config→interview→scorecard
        ├── components/
        │   ├── resume/
        │   │   ├── ResumeUploader.tsx   # Drag-drop + paste upload
        │   │   └── ResumeCard.tsx       # Parsed resume review
        │   └── interview/
        │       ├── InterviewConfigurator.tsx  # Archetype + company picker
        │       ├── VoiceRecorder.tsx          # Mic recording + waveform
        │       ├── EvaluationCard.tsx         # Per-answer feedback
        │       └── ScorecardView.tsx          # Final hire recommendation
        ├── hooks/
        │   └── useVoiceRecorder.ts   # MediaRecorder + volume monitoring
        ├── lib/api.ts                # Axios API client
        └── types/index.ts            # TypeScript definitions
```

---

## 🚀 Quick Start (Local)

### Prerequisites
- Python 3.10+
- Node.js 18+
- An Anthropic API key → https://console.anthropic.com

### 1. Clone & configure
```bash
git clone <repo>
cd interviewos
cp .env.example .env
# Open .env and set: ANTHROPIC_API_KEY=your_key_here
```

### 2. Start backend
```bash
cd backend
python -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py
# → Running on http://localhost:5000
```

### 3. Start frontend
```bash
cd frontend
npm install
npm run dev
# → Running on http://localhost:3000
```

### 4. Open the app
Go to **http://localhost:3000** — click "Upload Resume & Start" or try the demo.

---

## 🐳 Docker Compose (One Command)

```bash
cp .env.example .env
# Edit .env → add ANTHROPIC_API_KEY

docker-compose up --build
# Frontend: http://localhost:3000
# Backend:  http://localhost:5000
```

---

## 🎭 Interviewer Archetypes

| Key | Name | Style | Companies |
|-----|------|-------|-----------|
| `challenger` | The Challenger | Friendly but always digs deeper | Google, Meta, LinkedIn |
| `bar_raiser` | The Bar Raiser | Direct, principles-focused | Amazon, Uber, Salesforce |
| `collaborator` | The Collaborator | Supportive, works with you | Microsoft, Adobe, IBM |
| `hustler` | The Hustler | Fast-paced, product-focused | Stripe, Startups, Figma |
| `analyst` | The Analyst | Precision + time pressure | Goldman Sachs, Citadel |

---

## 📡 API Reference

### Resume
```
POST /api/v1/resumes/upload          multipart/form-data { file }
POST /api/v1/resumes/parse-text      { "text": "..." }
```

### Interviews
```
POST /api/v1/interviews/start        { parsed_resume, archetype, target_company, ... }
GET  /api/v1/interviews/:id/next-question
GET  /api/v1/interviews/:id/status
POST /api/v1/interviews/:id/complete
GET  /api/v1/interviews/archetypes
```

### Evaluation
```
POST /api/v1/evaluation/answer       { question, answer, candidate_context, session_id }
POST /api/v1/evaluation/text-quality { "text": "..." }
GET  /api/v1/evaluation/scorecard/:session_id
```

---

## ⚠️ Without an API Key

InterviewOS still works without an Anthropic key — it falls back to:
- **Resume parsing**: regex-based skill detection
- **Question generation**: template questions based on detected skills
- **Evaluation**: rule-based scoring (word count, filler word rate, structure)

Set `ANTHROPIC_API_KEY` for the full AI experience.

---

## 🗺️ Roadmap

**Phase 2** — Whisper STT, webcam stress monitoring, voice confidence, PostgreSQL storage

**Phase 3** — Community question bank, readiness score, Stripe payments, peer matching

**Phase 4** — Whiteboard canvas, mobile app, company-specific question banks

---

## 🛠️ Stack

**Backend** Python 3.11 · Flask · Flask-SocketIO · Anthropic SDK · pdfplumber · python-docx

**Frontend** Next.js 14 · TypeScript · TailwindCSS · Framer Motion · Web Audio API · Recharts

**AI** Claude claude-opus-4-5 — resume parsing, question generation, answer evaluation, scorecard

---

Built with ❤️ and Claude AI.
