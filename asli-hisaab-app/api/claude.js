// Vercel Serverless Function — runs on server, NOT in the browser.
// Your Anthropic API key stays here, safe. The frontend never sees it.
//
// Setup: in your Vercel project settings, add an Environment Variable:
//   ANTHROPIC_API_KEY = sk-ant-xxxxxxxxxxxx
//
// This function does nothing but forward the request to Anthropic's real API
// and return the response — it's a thin, safe proxy.

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Only POST allowed" });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "ANTHROPIC_API_KEY environment variable set nahi hai Vercel project settings me." });
    return;
  }

  try {
    const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(req.body),
    });

    const data = await anthropicResponse.json();
    res.status(anthropicResponse.status).json(data);
  } catch (err) {
    console.error("Claude proxy error:", err);
    res.status(500).json({ error: "AI request failed: " + err.message });
  }
}
