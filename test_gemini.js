const { GoogleGenerativeAI } = require('@google/generative-ai');
require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY;
console.log('Using API key:', apiKey ? (apiKey.substring(0, 8) + '...') : 'undefined');

const genAI = new GoogleGenerativeAI(apiKey || '');

const modelsToTest = [
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash'
];

async function testAll() {
  for (const modelName of modelsToTest) {
    try {
      console.log(`Testing model: ${modelName}...`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: 'Hello, reply only with JSON: {"status": "ok"}' }] }],
        generationConfig: { responseMimeType: 'application/json' }
      });
      console.log(`✅ Success (${modelName}):`, result.response.text().trim());
    } catch (err) {
      console.error(`❌ Error (${modelName}):`, err.message);
    }
    console.log('--------------------------------------------------');
  }
}

testAll();
