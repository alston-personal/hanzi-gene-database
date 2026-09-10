require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY;

async function generateContentWithFetch(modelName, apiKey, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{ text: prompt }]
      }],
      generationConfig: {
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const errorMsg = errorData.error?.message || `HTTP error! status: ${response.status}`;
    throw new Error(errorMsg);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Empty response or invalid format from Gemini API');
  }
  return text;
}

async function run() {
  try {
    const result = await generateContentWithFetch('gemini-3.5-flash', apiKey, 'Hello, reply only with JSON: {"status": "ok"}');
    console.log('✅ Fetch Success:', result);
  } catch (err) {
    console.error('❌ Fetch Error:', err.message);
  }
}

run();
