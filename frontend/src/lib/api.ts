/**
 * InterviewOS - API Client
 * Centralized HTTP client for all backend API calls.
 */

import axios from "axios";
import { useAuth } from "@clerk/nextjs";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5003/api/v1";

// Create axios instance
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 60000, // 60s for AI operations
  headers: {
    "Content-Type": "application/json",
  },
});

// ─── Clerk Auth Interceptor ──────────────────────────────────────────────────

// This function adds the Clerk token to every request
export const attachAuthInterceptor = () => {
  // This will be called from a React component
  // For now, we'll create a token getter that can be set later
  let tokenGetter: (() => Promise<string | null>) | null = null;

  const setTokenGetter = (getter: () => Promise<string | null>) => {
    tokenGetter = getter;
  };

  // Add request interceptor
  api.interceptors.request.use(
    async (config) => {
      if (tokenGetter) {
        const token = await tokenGetter();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  return { setTokenGetter };
};

// Initialize interceptor
const { setTokenGetter } = attachAuthInterceptor();

// ─── Helper to get token from Clerk (to be used in components) ───────────────

export const initApiAuth = (getToken: () => Promise<string | null>) => {
  setTokenGetter(getToken);
};

// ─── Resume API ───────────────────────────────────────────────────────────────

export const resumeApi = {
  /**
   * Upload a resume file (PDF/DOCX/TXT) for AI parsing
   */
  upload: async (file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    const response = await api.post("/resumes/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return response.data;
  },

  /**
   * Parse resume from pasted text
   */
  parseText: async (text: string) => {
    const response = await api.post("/resumes/parse-text", { text });
    return response.data;
  },
};

// ─── Interview API ─────────────────────────────────────────────────────────────

export const interviewApi = {
  /**
   * Start a new interview session
   */
  start: async (params: {
    parsed_resume: object;
    archetype?: string;
    target_company?: string;
    interview_type?: string;
    num_questions?: number;
    target_role?: string;
  }) => {
    const response = await api.post("/interviews/start", params);
    return response.data;
  },

  /**
   * Get the next question in a session
   */
  nextQuestion: async (sessionId: string) => {
    const response = await api.get(`/interviews/${sessionId}/next-question`);
    return response.data;
  },

  /**
   * Get session status
   */
  getStatus: async (sessionId: string) => {
    const response = await api.get(`/interviews/${sessionId}/status`);
    return response.data;
  },

  /**
   * Complete the session
   */
  complete: async (sessionId: string) => {
    const response = await api.post(`/interviews/${sessionId}/complete`);
    return response.data;
  },

  /**
   * Get available interviewer archetypes
   */
  getArchetypes: async () => {
    const response = await api.get("/interviews/archetypes");
    return response.data;
  },
};

// ─── Sessions API (NEW) ───────────────────────────────────────────────────────

export const sessionsApi = {
  /**
   * Get all sessions for current user
   */
  getAll: async () => {
    const response = await api.get("/sessions");
    return response.data;
  },

  /**
   * Save a session to backend
   */
  save: async (sessionData: {
    session_id: string;
    parsed_resume?: object;
    config?: object;
    qa_pairs?: object[];
    whiteboard_data?: object;
    scorecard?: object;
    status?: string;
    total_questions?: number;
  }) => {
    const response = await api.post("/sessions", sessionData);
    return response.data;
  },

  /**
   * Get a specific session
   */
  get: async (sessionId: string) => {
    const response = await api.get(`/sessions/${sessionId}`);
    return response.data;
  },

  /**
   * Delete a session
   */
  delete: async (sessionId: string) => {
    const response = await api.delete(`/sessions/${sessionId}`);
    return response.data;
  },
};

// ─── Evaluation API ───────────────────────────────────────────────────────────

export const evaluationApi = {
  /**
   * Evaluate a single interview answer
   */
  evaluate: async (params: {
    question: object;
    answer: string;
    candidate_context?: object;
    archetype?: string;
    session_id?: string;
  }) => {
    const response = await api.post("/evaluation/answer", params);
    return response.data;
  },

  /**
   * Analyze text quality (filler words, structure, etc.)
   */
  analyzeText: async (text: string) => {
    const response = await api.post("/evaluation/text-quality", { text });
    return response.data;
  },

  /**
   * Get full session scorecard
   */
  getScorecard: async (sessionId: string) => {
    const response = await api.get(`/evaluation/scorecard/${sessionId}`);
    return response.data;
  },
};

// ─── Questions API ────────────────────────────────────────────────────────────

export const questionsApi = {
  generate: async (params: {
    parsed_resume: object;
    archetype?: string;
    num_questions?: number;
    target_company?: string;
    interview_type?: string;
  }) => {
    const response = await api.post("/questions/generate", params);
    return response.data;
  },

  followUp: async (params: {
    conversation_history: Array<{ role: string; content: string }>;
    archetype: string;
    parsed_resume: object;
  }) => {
    const response = await api.post("/questions/follow-up", params);
    return response.data;
  },
};

// ─── Subscription API ──────────────────────────────────────────────────────────

export const subscriptionApi = {
  getPlans: async () => {
    const response = await api.get("/subscription/plans");
    return response.data;
  },

  getStatus: async () => {
    const response = await api.get("/subscription/status");
    return response.data;
  },

  createCheckout: async (plan: string = "pro") => {
    const response = await api.post("/subscription/create-checkout", { plan });
    return response.data;
  },

  createPortal: async () => {
    const response = await api.post("/subscription/create-portal");
    return response.data;
  },

  cancel: async () => {
    const response = await api.post("/subscription/cancel");
    return response.data;
  },
};

// ─── Auth Management API (Clerk handles most, but keeping for backend sync) ───

export const authApi = {
  updateProfile: async (data: { name?: string; avatar_url?: string }) => {
    const response = await api.put("/auth/me", data);
    return response.data;
  },

  changePassword: async (oldPassword: string, newPassword: string) => {
    const response = await api.post("/auth/change-password", {
      old_password: oldPassword,
      new_password: newPassword,
    });
    return response.data;
  },

  forgotPassword: async (email: string) => {
    const response = await api.post("/auth/forgot-password", { email });
    return response.data;
  },

  resetPassword: async (token: string, password: string) => {
    const response = await api.post("/auth/reset-password", {
      token,
      password,
    });
    return response.data;
  },

  deleteAccount: async () => {
    const response = await api.delete("/auth/me");
    return response.data;
  },
};

export default api;
