#!/bin/bash
# InterviewOS — One-command local startup script
set -e

echo "╔═══════════════════════════════════════╗"
echo "║         InterviewOS Startup           ║"
echo "╚═══════════════════════════════════════╝"

# Check .env
if [ ! -f .env ]; then
  cp .env.example .env
  echo "⚠️  Created .env from .env.example"
  echo "   Add your ANTHROPIC_API_KEY to .env for full AI features"
fi

# Start backend
echo ""
echo "Starting backend (Flask)..."
cd backend
if [ ! -d "venv" ]; then
  python3 -m venv venv
  echo "  Virtual environment created"
fi
source venv/bin/activate
pip install -r requirements.txt -q
python app.py &
BACKEND_PID=$!
echo "  Backend PID: $BACKEND_PID"
cd ..

# Wait for backend
echo "  Waiting for backend to start..."
sleep 3

# Start frontend
echo ""
echo "Starting frontend (Next.js)..."
cd frontend
if [ ! -d "node_modules" ]; then
  npm install
fi
npm run dev &
FRONTEND_PID=$!
echo "  Frontend PID: $FRONTEND_PID"
cd ..

echo ""
echo "╔═══════════════════════════════════════╗"
echo "║  InterviewOS is running!              ║"
echo "║                                       ║"
echo "║  Frontend: http://localhost:3000      ║"
echo "║  Backend:  http://localhost:5000      ║"
echo "║  API docs: http://localhost:5000/api/health"
echo "╚═══════════════════════════════════════╝"
echo ""
echo "Press Ctrl+C to stop both servers"

# Cleanup on exit
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" SIGINT SIGTERM
wait
