// Thin client for the Private Knowledge Workspace FastAPI backend.
// Every function here maps 1:1 to an endpoint in main.py — no invented
// routes, no client-side guessing about shapes the backend doesn't return.

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...options.headers,
      },
    });
  } catch (err) {
    throw new ApiError(
      `Could not reach the backend at ${API_BASE_URL}. Is it running (uvicorn main:app --reload) and is CORS enabled?`,
      0
    );
  }

  let body = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    const detail = (body && body.detail) || res.statusText || "Request failed";
    throw new ApiError(detail, res.status);
  }
  return body;
}

function postJSON(path, payload) {
  return request(path, { method: "POST", body: JSON.stringify(payload) });
}

export const api = {
  health: () => request("/health"),

  documents: () => request("/documents"),

  collections: () => request("/collections"),

  upload: (file, onProgress) => {
    // Uses XHR instead of fetch so we can report upload progress for large files.
    const form = new FormData();
    form.append("file", file);
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}/upload`);
      xhr.upload.onprogress = (e) => {
        if (onProgress && e.lengthComputable) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        let parsed = null;
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          // fall through
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new ApiError((parsed && parsed.detail) || "Upload failed", xhr.status));
        }
      };
      xhr.onerror = () =>
        reject(
          new ApiError(
            `Could not reach the backend at ${API_BASE_URL}. Is it running and is CORS enabled?`,
            0
          )
        );
      xhr.send(form);
    });
  },

  search: ({ query, topK = 5, docIds = null }) =>
    postJSON("/search", { query, top_k: topK, doc_ids: docIds }),

  chat: ({ message, docIds = null, topK = 5 }) =>
    postJSON("/chat", { message, doc_ids: docIds, top_k: topK }),

  summarize: ({ docId, focus = null, style = "concise" }) =>
    postJSON("/summarize", { doc_id: docId, focus, style }),

  rewrite: ({ text = null, docId = null, chunkIndex = null, mode, targetLanguage = null }) =>
    postJSON("/rewrite", {
      text,
      doc_id: docId,
      chunk_index: chunkIndex,
      mode,
      target_language: targetLanguage,
    }),

  compare: ({ docIdA, docIdB }) =>
    postJSON("/compare", { doc_id_a: docIdA, doc_id_b: docIdB }),
};

export { ApiError };
