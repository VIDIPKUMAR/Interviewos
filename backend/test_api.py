#!/usr/bin/env python3
"""
InterviewOS - API Integration Test
Tests all Phase 1 endpoints against a running backend.
Usage: python test_api.py [base_url]
"""

import sys
import json
import requests

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5000/api/v1"

SAMPLE_RESUME = """
Jane Smith | jane@example.com | github.com/janesmith

EXPERIENCE
Senior Software Engineer — Stripe (2021-Present)
- Built payment processing system handling 10M transactions/day
- Led team of 5 on checkout optimization, reducing P95 latency 40%
- Technologies: Python, Go, PostgreSQL, Redis, Kafka, AWS, Kubernetes

Software Engineer — Airbnb (2019-2021)
- Built React host dashboard used by 500K active hosts
- Implemented real-time availability via WebSockets
- Technologies: React, TypeScript, Node.js, MongoDB, GraphQL

SKILLS
Python, Go, TypeScript, React, PostgreSQL, Redis, MongoDB, Kafka, Docker, Kubernetes, AWS

EDUCATION
BS Computer Science — Stanford, 2019
"""

GREEN = "\033[92m"
RED = "\033[91m"
BLUE = "\033[94m"
RESET = "\033[0m"

passed = 0
failed = 0


def test(name, fn):
    global passed, failed
    try:
        result = fn()
        print(f"  {GREEN}✓{RESET} {name}")
        passed += 1
        return result
    except AssertionError as e:
        print(f"  {RED}✗{RESET} {name}: {e}")
        failed += 1
        return None
    except Exception as e:
        print(f"  {RED}✗{RESET} {name}: {type(e).__name__}: {e}")
        failed += 1
        return None


def run_tests():
    print(f"\n{'='*50}")
    print(f"  InterviewOS API Tests — {BASE_URL}")
    print(f"{'='*50}\n")

    # ── Health ──────────────────────────────────────────
    print("[ Health Check ]")
    test("GET /health returns 200", lambda: (
        setattr(run_tests, '_r', requests.get(BASE_URL.replace("/api/v1", "/api/health"), timeout=5)) or
        run_tests._r
    ) and None or _assert_health())

    def _assert_health():
        r = requests.get(BASE_URL.replace("/api/v1", "/api/health"), timeout=5)
        assert r.status_code == 200, f"Got {r.status_code}"
        assert r.json()["status"] == "ok"

    test("Health endpoint", _assert_health)

    # ── Resume ──────────────────────────────────────────
    print("\n[ Resume API ]")

    parsed_resume = None

    def _parse_resume():
        nonlocal parsed_resume
        r = requests.post(f"{BASE_URL}/resumes/parse-text",
                          json={"text": SAMPLE_RESUME}, timeout=30)
        assert r.status_code == 200, f"Got {r.status_code}: {r.text[:200]}"
        data = r.json()
        assert data["success"] is True
        assert "parsed_data" in data
        pd = data["parsed_data"]
        assert "technical_skills" in pd
        assert "seniority_level" in pd
        parsed_resume = pd
        return pd

    test("POST /resumes/parse-text", _parse_resume)

    if parsed_resume is None:
        print(f"  {BLUE}→{RESET} Skipping downstream tests — resume parsing failed")
        _print_summary()
        return

    def _check_skills():
        assert isinstance(parsed_resume.get("technical_skills"), dict)
        skills_flat = [s for skills in parsed_resume["technical_skills"].values() for s in skills]
        assert len(skills_flat) > 0, "No skills extracted"

    test("Resume has detected skills", _check_skills)

    def _check_seniority():
        assert parsed_resume.get("seniority_level") in ["junior", "mid", "senior", "staff", "principal"]

    test("Resume has valid seniority", _check_seniority)

    # ── Interviews ──────────────────────────────────────
    print("\n[ Interview API ]")
    session_id = None
    questions = []
    first_q = None

    def _get_archetypes():
        r = requests.get(f"{BASE_URL}/interviews/archetypes", timeout=5)
        assert r.status_code == 200
        data = r.json()
        assert "archetypes" in data
        assert "challenger" in data["archetypes"]

    test("GET /interviews/archetypes", _get_archetypes)

    def _start_interview():
        nonlocal session_id, questions, first_q
        r = requests.post(f"{BASE_URL}/interviews/start", json={
            "parsed_resume": parsed_resume,
            "archetype": "challenger",
            "target_company": "Google",
            "interview_type": "full",
            "num_questions": 4,
        }, timeout=60)
        assert r.status_code == 200, f"Got {r.status_code}: {r.text[:300]}"
        data = r.json()
        assert data["success"] is True
        assert "session_id" in data
        session_id = data["session_id"]
        questions = data.get("questions", [])
        first_q = data.get("first_question") or (questions[0] if questions else None)
        assert first_q is not None, "No questions returned"

    test("POST /interviews/start", _start_interview)

    if session_id is None:
        print(f"  {BLUE}→{RESET} Skipping — session start failed")
    else:
        def _next_question():
            r = requests.get(f"{BASE_URL}/interviews/{session_id}/next-question", timeout=5)
            assert r.status_code == 200

        test("GET /interviews/:id/next-question", _next_question)

        def _session_status():
            r = requests.get(f"{BASE_URL}/interviews/{session_id}/status", timeout=5)
            assert r.status_code == 200
            data = r.json()
            assert data["status"] == "active"

        test("GET /interviews/:id/status — active", _session_status)

        print(f"\n  {BLUE}→{RESET} Session ID: {session_id}")
        print(f"  {BLUE}→{RESET} Questions: {len(questions)}")

        # ── Evaluation ────────────────────────────────────
        print("\n[ Evaluation API ]")

        sample_q = first_q or {
            "id": 1, "type": "technical_deep_dive", "difficulty": "medium",
            "question": "How does Redis handle data persistence?",
            "what_to_look_for": "RDB vs AOF knowledge",
        }

        sample_answer = (
            "Redis offers two persistence strategies. RDB snapshots are written at intervals "
            "— great for backups but you lose recent data on crash. AOF logs every write command "
            "so you can replay it fully on restart. In production at Stripe we used AOF with "
            "fsync every second, which gives at most one second of loss. You can combine both: "
            "use RDB for fast recovery and AOF for completeness."
        )

        evaluation = None

        def _evaluate_answer():
            nonlocal evaluation
            r = requests.post(f"{BASE_URL}/evaluation/answer", json={
                "question": sample_q,
                "answer": sample_answer,
                "candidate_context": {
                    "seniority_level": parsed_resume.get("seniority_level", "mid"),
                    "target_company": "Google",
                    "strengths": parsed_resume.get("strengths", []),
                },
                "archetype": "challenger",
                "session_id": session_id,
            }, timeout=60)
            assert r.status_code == 200, f"Got {r.status_code}: {r.text[:300]}"
            data = r.json()
            assert data["success"] is True
            ev = data["evaluation"]
            assert "overall_score" in ev, "Missing overall_score"
            assert "hiring_signal" in ev, "Missing hiring_signal"
            assert 1 <= ev["overall_score"] <= 10, f"Score out of range: {ev['overall_score']}"
            valid_signals = ["strong_hire", "hire", "lean_hire", "no_hire", "strong_no_hire"]
            assert ev["hiring_signal"] in valid_signals, f"Invalid signal: {ev['hiring_signal']}"
            evaluation = ev

        test("POST /evaluation/answer", _evaluate_answer)

        if evaluation:
            def _check_dimensions():
                assert "dimension_scores" in evaluation
                assert len(evaluation["dimension_scores"]) == 5

            test("Evaluation has 5 dimension scores", _check_dimensions)

            def _check_text_quality():
                assert "text_quality" in evaluation
                tq = evaluation["text_quality"]
                assert "word_count" in tq
                assert tq["word_count"] > 0

            test("Evaluation has text quality metrics", _check_text_quality)

            score = evaluation.get("overall_score", 0)
            signal = evaluation.get("hiring_signal", "?")
            print(f"  {BLUE}→{RESET} Score: {score}/10 — {signal.replace('_',' ').title()}")

        def _text_quality():
            r = requests.post(f"{BASE_URL}/evaluation/text-quality",
                              json={"text": "Um so basically like I would you know use Redis."},
                              timeout=5)
            assert r.status_code == 200
            tq = r.json()["analysis"]
            assert tq["filler_word_count"] > 0, "Should detect filler words"

        test("POST /evaluation/text-quality detects fillers", _text_quality)

        def _complete_session():
            r = requests.post(f"{BASE_URL}/interviews/{session_id}/complete", timeout=5)
            assert r.status_code == 200

        test("POST /interviews/:id/complete", _complete_session)

        def _get_scorecard():
            r = requests.get(f"{BASE_URL}/evaluation/scorecard/{session_id}", timeout=60)
            assert r.status_code == 200
            data = r.json()
            assert data["success"] is True
            assert "scorecard" in data
            sc = data["scorecard"]
            assert "overall_score" in sc
            assert "final_recommendation" in sc
            return sc

        sc = test("GET /evaluation/scorecard/:id", _get_scorecard)
        if sc:
            print(f"  {BLUE}→{RESET} Final: {sc.get('overall_score',0)}/10 — {sc.get('final_recommendation','?')}")

    # ── Auth ────────────────────────────────────────────
    print("\n[ Auth API ]")

    def _register():
        r = requests.post(f"{BASE_URL}/auth/register",
                          json={"email": "test@interviewos.io", "name": "Test"}, timeout=5)
        assert r.status_code == 200

    test("POST /auth/register", _register)

    def _me():
        r = requests.get(f"{BASE_URL}/auth/me", timeout=5)
        assert r.status_code == 200

    test("GET /auth/me", _me)

    _print_summary()


def _print_summary():
    print(f"\n{'='*50}")
    print(f"  Results: {GREEN}{passed} passed{RESET}, {RED}{failed} failed{RESET}")
    print(f"{'='*50}\n")
    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    try:
        run_tests()
    except requests.exceptions.ConnectionError:
        print(f"\n  {RED}✗{RESET} Cannot connect to {BASE_URL}")
        print(f"  Start backend: cd backend && python app.py\n")
        sys.exit(1)
