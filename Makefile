# InterviewOS — Development Makefile
.PHONY: help setup backend frontend dev test clean docker

help:
	@echo "InterviewOS Development Commands"
	@echo "================================="
	@echo "  make setup      Install all dependencies"
	@echo "  make backend    Start Flask API (port 5000)"
	@echo "  make frontend   Start Next.js dev server (port 3000)"
	@echo "  make dev        Start both servers concurrently"
	@echo "  make test       Run API integration tests"
	@echo "  make docker     Build and run via Docker Compose"
	@echo "  make clean      Remove node_modules, venv, __pycache__"

setup:
	@echo "Setting up backend..."
	cd backend && python3 -m venv venv && \
		. venv/bin/activate && \
		pip install -r requirements.txt -q
	@echo "Setting up frontend..."
	cd frontend && npm install --silent
	@echo "Done! Copy .env.example to .env and add your ANTHROPIC_API_KEY"

backend:
	@echo "Starting InterviewOS backend..."
	cd backend && . venv/bin/activate && python app.py

frontend:
	@echo "Starting InterviewOS frontend..."
	cd frontend && npm run dev

dev:
	@echo "Starting InterviewOS (both servers)..."
	./start.sh

test:
	@echo "Running API tests (backend must be running)..."
	cd backend && . venv/bin/activate && python test_api.py

docker:
	@test -f .env || (cp .env.example .env && echo "Created .env — add ANTHROPIC_API_KEY to .env")
	docker-compose up --build

clean:
	find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
	find . -name "*.pyc" -delete 2>/dev/null || true
	rm -rf frontend/node_modules frontend/.next 2>/dev/null || true
	rm -rf backend/venv 2>/dev/null || true
	@echo "Cleaned!"
