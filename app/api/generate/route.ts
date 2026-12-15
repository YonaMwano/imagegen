import { NextRequest, NextResponse } from "next/server";

const API_BASE = "https://api.idea.ai/genai/v1";
const MODEL = "flux-3.1-image-fast";

export const maxDuration = 60; // allow longer for polling on Vercel

async function pollGeneration(
  generationId: string,
  apiKey: string,
  maxAttempts = 40
): Promise<any> {
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(`${API_BASE}/generations/${generationId}`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Poll failed (${res.status}): ${text}`);
    }

    const data = await res.json();
    const status = data.status;

    if (status === "completed") {
      return data;
    }
    if (status === "failed" || status === "cancelled") {
      throw new Error(
        data.error?.message || data.message || `Generation ${status}`
      );
    }

    // upload_pending / pending / processing
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("Timed out waiting for generation");
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.IDEA_AI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "IDEA_AI_API_KEY is not configured on the server" },
      { status: 500 }
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let prompt = "";
    let modality: "textToImage" | "imageToImage" = "textToImage";
    let file: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      prompt = (form.get("prompt") as string) || "";
      const mode = (form.get("mode") as string) || "textToImage";
      modality = mode === "imageToImage" ? "imageToImage" : "textToImage";
      const f = form.get("file");
      if (f && f instanceof File && f.size > 0) {
        file = f;
      }
    } else {
      const body = await req.json();
      prompt = body.prompt || "";
      modality = body.modality === "imageToImage" ? "imageToImage" : "textToImage";
    }

    if (!prompt.trim()) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    if (modality === "imageToImage" && !file) {
      return NextResponse.json(
        { error: "An image file is required for image-to-image" },
        { status: 400 }
      );
    }

    // Build generation request body
    const genBody: Record<string, any> = {
      model: MODEL,
      modality,
      prompt: prompt.trim(),
    };

    if (modality === "imageToImage" && file) {
      genBody.files = [
        {
          fileName: file.name || "input.png",
          mimeType: file.type || "image/png",
          fileSizeBytes: file.size,
        },
      ];
    }

    // 1. Create generation
    const createRes = await fetch(`${API_BASE}/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(genBody),
    });

    if (!createRes.ok) {
      const errText = await createRes.text();
      console.error("Create generation error:", errText);
      return NextResponse.json(
        { error: `API error (${createRes.status}): ${errText}` },
        { status: createRes.status }
      );
    }

    const createData = await createRes.json();
    const generationId = createData.id;

    // 2. Upload file if image-to-image
    if (modality === "imageToImage" && file && createData.uploads?.[0]?.uploadUrl) {
      const uploadUrl = createData.uploads[0].uploadUrl;
      const buffer = Buffer.from(await file.arrayBuffer());

      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || "image/png",
        },
        body: buffer,
      });

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        return NextResponse.json(
          { error: `Upload failed (${uploadRes.status}): ${errText}` },
          { status: 500 }
        );
      }
    }

    // 3. Poll until complete
    const result = await pollGeneration(generationId, apiKey);

    // Extract output URL
    const outputs = result.output || result.outputs || [];
    const imageUrl =
      outputs[0]?.url ||
      outputs[0]?.imageUrl ||
      result.url ||
      null;

    if (!imageUrl) {
      return NextResponse.json(
        {
          error: "Generation completed but no image URL found",
          raw: result,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      id: generationId,
      imageUrl,
      status: result.status,
    });
  } catch (err: any) {
    console.error("Generate error:", err);
    return NextResponse.json(
      { error: err.message || "Internal server error" },
      { status: 500 }
    );
  }
}