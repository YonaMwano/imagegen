"use client";

import { useState, useRef, useCallback } from "react";

type Mode = "textToImage" | "imageToImage";

export default function Home() {
  const [mode, setMode] = useState<Mode>("textToImage");
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: string; message: string } | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback((f: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (!f) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    if (!f.type.startsWith("image/")) {
      setStatus({ type: "error", message: "Please select an image file" });
      return;
    }
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setStatus(null);
  }, [previewUrl]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.currentTarget.classList.remove("dragover");
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const generate = async () => {
    if (!prompt.trim()) {
      setStatus({ type: "error", message: "Please enter a prompt" });
      return;
    }
    if (mode === "imageToImage" && !file) {
      setStatus({ type: "error", message: "Please upload an image for image-to-image" });
      return;
    }

    setLoading(true);
    setStatus({ type: "loading", message: "Creating generation… this can take 10–40 seconds" });
    setResultUrl(null);

    try {
      const form = new FormData();
      form.append("prompt", prompt.trim());
      form.append("mode", mode);
      if (file && mode === "imageToImage") {
        form.append("file", file);
      }

      const res = await fetch("/api/generate", {
        method: "POST",
        body: form,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      setResultUrl(data.imageUrl);
      setStatus({ type: "success", message: "Generation completed!" });
    } catch (err: any) {
      setStatus({ type: "error", message: err.message || "Something went wrong" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container">
      <header>
        <h1>Idea AI Image Studio</h1>
        <p>Text-to-Image &amp; Image-to-Image powered by flux-3.1-image-fast</p>
      </header>

      <div className="card">
        <div className="tabs">
          <button
            className={`tab ${mode === "textToImage" ? "active" : ""}`}
            onClick={() => setMode("textToImage")}
            type="button"
          >
            Text → Image
          </button>
          <button
            className={`tab ${mode === "imageToImage" ? "active" : ""}`}
            onClick={() => setMode("imageToImage")}
            type="button"
          >
            Image → Image
          </button>
        </div>

        <label htmlFor="prompt">Prompt</label>
        <textarea
          id="prompt"
          placeholder={
            mode === "textToImage"
              ? "A serene Japanese garden at dusk, cherry blossoms falling, soft golden light…"
              : "Change the background to a sunset beach, keep the subject the same…"
          }
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={loading}
        />

        {mode === "imageToImage" && (
          <>
            <label>Source image</label>
            <div
              className="file-area"
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add("dragover");
              }}
              onDragLeave={(e) => e.currentTarget.classList.remove("dragover")}
              onDrop={onDrop}
            >
              <label className="file-label" htmlFor="file-input">
                {file ? "Change image" : "Choose or drop an image"}
              </label>
              <input
                id="file-input"
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => handleFile(e.target.files?.[0] || null)}
                disabled={loading}
              />
              {previewUrl && (
                <img src={previewUrl} alt="Preview" className="preview-img" />
              )}
            </div>
          </>
        )}

        <button
          className="generate-btn"
          onClick={generate}
          disabled={loading}
          type="button"
        >
          {loading ? "Generating…" : "Generate"}
        </button>

        {status && (
          <div className={`status ${status.type}`}>{status.message}</div>
        )}

        {resultUrl && (
          <div className="result">
            <img src={resultUrl} alt="Generated result" />
            <div>
              <a href={resultUrl} target="_blank" rel="noopener noreferrer">
                Open full size ↗
              </a>
            </div>
          </div>
        )}
      </div>

      <div className="footer">
        Uses{" "}
        <a href="https://api.idea.ai" target="_blank" rel="noopener noreferrer">
          Idea AI / Creative Fabrica GenAI API
        </a>
        {" · "}
        Model: flux-3.1-image-fast
      </div>
    </div>
  );
}