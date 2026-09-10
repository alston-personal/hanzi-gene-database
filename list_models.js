require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY;

async function run() {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json();
    console.log('v1beta models:');
    if (data.models) {
      data.models.forEach(m => {
        console.log(`- ${m.name} (${m.displayName}) - supportedMethods: ${m.supportedMethods.join(', ')}`);
      });
    } else {
      console.log(data);
    }
  } catch (err) {
    console.error('Error fetching v1beta models:', err.message);
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1/models?key=${apiKey}`;
    const res = await fetch(url);
    const data = await res.json();
    console.log('\nv1 models:');
    if (data.models) {
      data.models.forEach(m => {
        console.log(`- ${m.name} (${m.displayName}) - supportedMethods: ${m.supportedMethods.join(', ')}`);
      });
    } else {
      console.log(data);
    }
  } catch (err) {
    console.error('Error fetching v1 models:', err.message);
  }
}

run();
