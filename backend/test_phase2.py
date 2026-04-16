#!/usr/bin/env python3
"""
InterviewOS Phase 2 - Integration Test
Tests all Phase 2 endpoints against a running backend.

Usage:
  python test_phase2.py [base_url]

  base_url defaults to http://localhost:5000/api/v2
"""

import sys
import json
import base64
import time
import requests

TEST_HEADERS = {
    'Content-Type': 'application/json',
    'X-Test-Mode': 'true'  # This bypasses any auth for testing
}

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5000/api/v2"
V1   = BASE.replace("/v2", "/v1")

GREEN  = "\033[92m"
RED    = "\033[91m"
BLUE   = "\033[94m"
YELLOW = "\033[93m"
RESET  = "\033[0m"

passed = failed = 0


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


def info(msg):
    print(f"  {BLUE}→{RESET} {msg}")


def section(name):
    print(f"\n{YELLOW}[ {name} ]{RESET}")


# ── Helpers ────────────────────────────────────────────────────────────────────

def make_fake_audio_b64() -> str:
    """Create a minimal fake audio payload for testing (just random bytes)."""
    # 1000 bytes that approximate WebM silence
    data = bytes([128 + int(10 * (i % 13 - 6)) for i in range(1000)])
    return base64.b64encode(data).decode()


SESSION_ID = f"test_session_{int(time.time())}"

# ─────────────────────────────────────────────────────────────────────────────

def run_tests():
    print(f"\n{'='*55}")
    print(f"  InterviewOS Phase 2 — Integration Tests")
    print(f"  Target: {BASE}")
    print(f"  Session ID: {SESSION_ID}")
    print(f"{'='*55}")

    # ── Health ────────────────────────────────────────────────────────────────
    section("Health")

    def _health():
        r = requests.get(BASE.replace("/api/v2", "/api/health"), headers=TEST_HEADERS, timeout=5)
        assert r.status_code == 200
        d = r.json()
        assert d["status"] == "ok"
        assert "version" in d
        v = d.get("version", "")
        info(f"Version: {v}")

    test("GET /health — ok", _health)

    # ── Whiteboard ────────────────────────────────────────────────────────────
    section("Whiteboard API")

    def _wb_start():
        r = requests.post(f"{BASE}/whiteboard/session/start", headers=TEST_HEADERS, json={
            "session_id": SESSION_ID,
            "question_text": "Design a URL shortener handling 100M req/day.",
            "question_type": "system_design",
        }, timeout=10)
        assert r.status_code == 200, f"{r.status_code}: {r.text[:200]}"
        d = r.json()
        assert d["success"] is True
        assert d["session_id"] == SESSION_ID
        info(f"Hint config: pause={d['hint_config']['pause_threshold_seconds']}s, erase={d['hint_config']['erase_struggle_threshold']}")

    test("POST /whiteboard/session/start", _wb_start)

    def _wb_stats():
        r = requests.get(f"{BASE}/whiteboard/session/{SESSION_ID}/stats", headers=TEST_HEADERS, timeout=5)
        assert r.status_code == 200
        d = r.json()
        assert "stats" in d
        assert d["stats"]["stroke_count"] == 0

    test("GET /whiteboard/session/:id/stats — initial zero", _wb_stats)

    def _wb_hint_manual():
        r = requests.post(f"{BASE}/whiteboard/hint", headers=TEST_HEADERS, json={
            "session_id": SESSION_ID,
            "context": {
                "question_text": "Design a URL shortener.",
                "last_elements": ["database", "load_balancer"],
            }
        }, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["success"] is True
        assert "hint" in d
        assert isinstance(d["hint"], str)
        assert len(d["hint"]) > 10
        info(f"AI hint: \"{d['hint'][:80]}...\"")

    test("POST /whiteboard/hint — manual request", _wb_hint_manual)

    def _wb_replay():
        r = requests.get(f"{BASE}/whiteboard/session/{SESSION_ID}/replay", headers=TEST_HEADERS, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert "events" in d
        assert "stats" in d
        assert "analysis" in d
        info(f"Replay events: {len(d['events'])}, analysis: {d['analysis'].get('verdict', 'N/A')}")

    test("GET /whiteboard/session/:id/replay", _wb_replay)

    # ── Whiteboard service internals ──────────────────────────────────────────
    section("Whiteboard Service (direct)")

    def _stroke_processing():
        from services.whiteboard_analyzer import process_stroke_event, _get_session
        # Feed some strokes
        for i in range(5):
            result = process_stroke_event(
                SESSION_ID,
                {"points": [{"x": i*10, "y": i*5}, {"x": i*10+5, "y": i*5+5}],
                 "tool": "pen", "color": "#e2e8f0", "width": 3},
                time.time()
            )
        session = _get_session(SESSION_ID)
        assert session["stats"]["stroke_count"] == 5
        info(f"Stroke count: {session['stats']['stroke_count']}")

    sys.path.insert(0, "/home/claude/interviewos-phase2/backend")
    test("Stroke processing accumulates correctly", _stroke_processing)

    def _pause_processing():
        from services.whiteboard_analyzer import process_pause_event
        result = process_pause_event(SESSION_ID, 8.0, {
            "question_text": "Design a URL shortener.",
            "last_elements": ["database"],
        })
        # Hint may or may not fire depending on cooldown — just check it returns
        assert isinstance(result, dict)
        assert "hint" in result
        info(f"Pause result: hint={'yes' if result['hint'] else 'no (cooldown or no strokes)'}")

    test("Pause event processing returns hint dict", _pause_processing)

    def _erase_processing():
        from services.whiteboard_analyzer import process_erase_event
        results = []
        for i in range(4):
            r = process_erase_event(SESSION_ID, {"x": 10, "y": 10, "w": 50, "h": 50}, time.time())
            results.append(r)
        assert all(isinstance(r, dict) for r in results)
        info(f"4 erases processed, hints: {sum(1 for r in results if r.get('hint'))}")

    test("Erase processing accumulates and checks threshold", _erase_processing)

    # ── Voice Analysis ────────────────────────────────────────────────────────
    section("Voice Analysis API")

    def _voice_analyze_chunk():
        r = requests.post(f"{BASE}/voice/analyze-chunk", headers=TEST_HEADERS, json={
            "session_id": SESSION_ID,
            "audio_b64": make_fake_audio_b64(),
            "duration_ms": 2000,
        }, timeout=15)
        assert r.status_code == 200, f"{r.status_code}: {r.text[:200]}"
        d = r.json()
        assert d["success"] is True
        assert "metrics" in d
        m = d["metrics"]
        assert "chunk" in m
        assert "session" in m
        assert 0 <= m["chunk"]["confidence"] <= 1
        info(f"Confidence: {m['chunk']['confidence']:.2f}, energy: {m['chunk']['energy_level']}")

    test("POST /voice/analyze-chunk — metrics returned", _voice_analyze_chunk)

    def _voice_summary():
        r = requests.get(f"{BASE}/voice/session/{SESSION_ID}/summary", headers=TEST_HEADERS, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["success"] is True
        assert "summary" in d
        assert "voice_score" in d
        assert 0 <= d["voice_score"] <= 10
        info(f"Voice score: {d['voice_score']:.1f}/10")

    test("GET /voice/session/:id/summary", _voice_summary)

    def _voice_transcript():
        r = requests.get(f"{BASE}/voice/session/{SESSION_ID}/transcript", headers=TEST_HEADERS, timeout=5)
        assert r.status_code == 200
        d = r.json()
        assert "transcript" in d
        info(f"Transcript length: {len(d['transcript'])} chars, chunks: {d['chunks']}")

    test("GET /voice/session/:id/transcript", _voice_transcript)

    # ── Voice service internals ───────────────────────────────────────────────
    section("Voice Service (direct)")

    def _audio_energy():
        from services.voice_analyzer import _decode_audio_energy
        energy = _decode_audio_energy(make_fake_audio_b64())
        assert "rms_energy" in energy
        assert "silence_ratio" in energy
        assert 0 <= energy["rms_energy"] <= 1
        assert 0 <= energy["silence_ratio"] <= 1
        info(f"RMS: {energy['rms_energy']:.3f}, silence: {energy['silence_ratio']:.3f}")

    test("Audio energy extraction from bytes", _audio_energy)

    def _confidence_from_energy():
        from services.voice_analyzer import _estimate_confidence_from_audio
        conf = _estimate_confidence_from_audio({"rms_energy": 0.5, "silence_ratio": 0.3})
        assert "confidence_score" in conf
        assert 0 < conf["confidence_score"] <= 1
        assert "is_speaking" in conf
        info(f"Confidence: {conf['confidence_score']:.3f}, speaking: {conf['is_speaking']}")

    test("Confidence estimation from energy metrics", _confidence_from_energy)

    def _filler_detection():
        from services.voice_analyzer import _analyze_transcript_chunk
        result = _analyze_transcript_chunk(
            "Um, so basically like, I would, you know, use Redis. It's sort of like a cache.", 3000
        )
        assert result["filler_count"] >= 3, f"Expected >= 3 fillers, got {result['filler_count']}: {result['filler_words_found']}"
        assert result["word_count"] > 0
        info(f"Detected {result['filler_count']} fillers in: {result['filler_words_found']}")

    test("Filler word detection in transcript", _filler_detection)

    def _voice_nudges():
        from services.voice_analyzer import _get_voice_nudges
        nudges = _get_voice_nudges(confidence=0.25, wpm=200, filler_rate=15)
        assert len(nudges) >= 2, f"Expected >= 2 nudges for low conf + fast pace + fillers, got {nudges}"
        types = [n["type"] for n in nudges]
        info(f"Nudges: {types}")

    test("Voice nudge generation for stress indicators", _voice_nudges)

    # ── Stress Analysis ───────────────────────────────────────────────────────
    section("Stress Analysis API")

    def _stress_frame():
        r = requests.post(f"{BASE}/stress/frame", headers=TEST_HEADERS, json={
            "session_id": SESSION_ID,
            "indicators": {
                "eye_contact": 0.65,
                "blink_rate": 18,
                "posture_score": 0.72,
                "movement_score": 0.2,
                "face_detected": True,
            }
        }, timeout=5)
        assert r.status_code == 200, f"{r.status_code}: {r.text[:200]}"
        d = r.json()
        assert d["success"] is True
        assert "stress_score" in d
        assert "stress_level" in d
        assert d["stress_level"] in ["low", "medium", "high", "unknown"]
        assert 0 <= d["stress_score"] <= 1
        info(f"Stress: {d['stress_score']:.3f} ({d['stress_level']})")

    test("POST /stress/frame — indicators processed", _stress_frame)

    # Feed many frames to build session data
    def _stress_feed_frames():
        for _ in range(20):
            r = requests.post(f"{BASE}/stress/frame", headers=TEST_HEADERS, json={
                "session_id": SESSION_ID,
                "indicators": {
                    "eye_contact": 0.55 + (0.3 * (_ % 5) / 5),
                    "blink_rate": 16 + (_ % 8),
                    "posture_score": 0.65,
                    "movement_score": 0.15 + (_ % 3) * 0.05,
                    "face_detected": True,
                }
            }, timeout=5)
            assert r.status_code == 200

    test("Feeding 20 stress frames to build session", _stress_feed_frames)

    def _stress_summary():
        r = requests.get(f"{BASE}/stress/session/{SESSION_ID}/summary", headers=TEST_HEADERS, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["success"] is True
        assert "aggregate" in d
        assert "timeline" in d
        assert "coaching_points" in d
        agg = d["aggregate"]
        assert "avg_stress_score" in agg
        assert "avg_eye_contact" in agg
        assert len(d["timeline"]) > 0
        info(f"Avg stress: {agg['avg_stress_score']:.3f}, eye: {agg['avg_eye_contact']}%, nudges: {agg['nudges_received']}")
        info(f"Rating: {d.get('stress_rating', 'N/A')}")

    test("GET /stress/session/:id/summary", _stress_summary)

    def _stress_nudges():
        r = requests.get(f"{BASE}/stress/nudges/{SESSION_ID}", headers=TEST_HEADERS, timeout=5)
        assert r.status_code == 200
        d = r.json()
        assert "nudges" in d
        info(f"Coaching nudges sent: {len(d['nudges'])}")

    test("GET /stress/nudges/:id", _stress_nudges)

    # ── Stress service internals ──────────────────────────────────────────────
    section("Stress Service (direct)")

    def _stress_computation():
        from services.stress_analyzer import _compute_stress_level
        score, level = _compute_stress_level(
            eye_contact=0.3,   # Low = stressed
            blink_rate=35,     # High = stressed
            posture=0.4,       # Low = stressed
            movement=0.6,      # High = stressed
            face_detected=True,
        )
        assert 0 <= score <= 1
        assert level in ["low", "medium", "high"]
        assert level in ["medium", "high"], f"Expected medium/high stress, got {level}"
        info(f"High-stress scenario: score={score:.3f}, level={level}")

    test("Stress computation: high-stress scenario", _stress_computation)

    def _stress_calm():
        from services.stress_analyzer import _compute_stress_level
        score, level = _compute_stress_level(
            eye_contact=0.85,
            blink_rate=16,
            posture=0.82,
            movement=0.1,
            face_detected=True,
        )
        assert level == "low", f"Expected low stress, got {level} (score={score:.3f})"
        info(f"Calm scenario: score={score:.3f}, level={level}")

    test("Stress computation: calm scenario", _stress_calm)

    # ── Phase 1 compatibility ─────────────────────────────────────────────────
    section("Phase 1 Backwards Compatibility")

    def _v1_health():
        r = requests.get(BASE.replace("/api/v2", "/api/health"), headers=TEST_HEADERS, timeout=5)
        assert r.status_code == 200

    test("Phase 1 health still responds", _v1_health)

    def _v1_archetypes():
        r = requests.get(f"{V1}/interviews/archetypes", headers=TEST_HEADERS, timeout=5)
        assert r.status_code == 200
        d = r.json()
        assert "archetypes" in d
        info(f"Phase 1 archetypes: {list(d['archetypes'].keys())}")

    test("Phase 1 /interviews/archetypes still works", _v1_archetypes)

    # ── Summary ───────────────────────────────────────────────────────────────
    print(f"\n{'='*55}")
    print(f"  Results: {GREEN}{passed} passed{RESET}  {RED}{failed} failed{RESET}  (total: {passed + failed})")
    print(f"{'='*55}\n")

    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    try:
        run_tests()
    except requests.exceptions.ConnectionError:
        print(f"\n  {RED}✗{RESET} Cannot connect to {BASE}")
        print(f"  {BLUE}→{RESET} Start backend: cd interviewos/backend && python app.py")
        print(f"  {BLUE}→{RESET} (Use the Phase 2 app.py that includes all new blueprints)\n")
        sys.exit(1)