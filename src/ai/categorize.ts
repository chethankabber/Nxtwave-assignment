import axios from "axios";
import { config } from "../config";
import { updateEmailCategory } from "../elastic/indexer";
import { log } from "../utils/logger";

type Category = "Interested" | "Meeting Booked" | "Not Interested" | "Spam" | "Out of Office";

/**
 * Ask Gemini to categorize the email body and return one of the allowed enum values.
 * Uses controlled generation: response_mime_type = application/json and a schema that enforces the category field as enum.
 *
 * Note: Endpoint and payload shape may vary by API version. If you use the Vertex AI Node SDK, adapt this call to the SDK.
 */
export async function categorizeText(text: string): Promise<Category> {
  const model = config.gemini.model || "gemini-1.5-pro";
  const apiKey = config.gemini.apiKey;
  if (!apiKey) throw new Error("No Gemini API key configured");

  // Define minimal JSON Schema to enforce enum
  const responseJsonSchema = {
    type: "object",
    properties: {
      category: {
        type: "string",
        enum: ["Interested", "Meeting Booked", "Not Interested", "Spam", "Out of Office"]
      }
    },
    required: ["category"]
  };

  // Construct prompt / instruction
  const prompt = `Classify the following email body into one of these categories:
  Interested, Meeting Booked, Not Interested, Spam, or Out of Office.
  Return JSON only with a single field 'category'. Do not include anything else.

  Email body:
  ${text}
  `;

  // Example URL - may differ by API/version. Use your API surface accordingly.
  const url = `https://generativelanguage.googleapis.com/v1alpha/models/${encodeURIComponent(
    model
  )}:generateContent`;

  try {
    const resp = await axios.post(
      url,
      {
        // The exact request body keys may differ across versions; this shape follows documented examples
        // using "contents" and "generationConfig" with response_mime_type/response_json_schema.
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          response_mime_type: "application/json",
          response_json_schema: responseJsonSchema
        }
      },
      {
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        timeout: 20_000
      }
    );

    // Attempt to parse model output
    const data = resp.data;
    // The exact response shape may differ. Typical field with generated content:
    // data.candidates[0].content / data[0].output or similar; we defensively search common places.
    const candidateJson =
      data?.candidates?.[0]?.content ||
      data?.candidates?.[0]?.mimeType && data?.candidates?.[0]?.content ||
      data?.outputs?.[0]?.content ||
      data?.candidates?.[0]?.output;

    // If the response already parsed JSON
    if (!candidateJson && typeof data === "object") {
      // maybe the response had structured JSON
      const str = JSON.stringify(data);
      const match = str.match(/"category"\s*:\s*"([^"]+)"/);
      if (match) return match[1] as Category;
    }

    // If the candidate is string, try parse
    let jsonText = null;
    if (typeof candidateJson === "string") {
      jsonText = candidateJson;
    } else if (typeof candidateJson === "object") {
      // some variants return object already
      const cat = candidateJson.category || candidateJson?.text;
      if (typeof cat === "string") {
        return cat as Category;
      } else if (candidateJson?.category) {
        return candidateJson.category as Category;
      } else {
        jsonText = JSON.stringify(candidateJson);
      }
    }

    if (!jsonText && data?.candidates?.[0]) {
      jsonText = JSON.stringify(data.candidates[0]);
    }

    if (jsonText) {
      // crude parse
      try {
        const parsed = JSON.parse(jsonText);
        if (parsed && parsed.category) {
          return parsed.category as Category;
        }
      } catch {
        // fallback: attempt regex
        const m = jsonText.match(/"category"\s*:\s*"([^"]+)"/);
        if (m) return m[1] as Category;
      }
    }

    throw new Error("Failed to parse Gemini response for category");
  } catch (err: any) {
    log.error("Gemini call failed", err?.response?.data || err.message || err);
    throw err;
  }
}

/**
 * Helper to categorize & update ES doc by id.
 * If doc.body is empty, we skip classification.
 */
export async function categorizeAndUpdate(doc: { id: string; body?: string }) {
  if (!doc.body) {
    log.info("No body to classify for", doc.id);
    return null;
  }
  try {
    const cat = await categorizeText(doc.body);
    await updateEmailCategory(doc.id, cat);
    return cat;
  } catch (err) {
    log.error("categorizeAndUpdate failed", err);
    return null;
  }
}
