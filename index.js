import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const GEMINI_MODEL = "gemini-2.5-flash";

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const PORT = 3000;

app.listen(PORT, () => console.log(`Server ready on http://localhost:${PORT}`));

function extractText(resp) {
    try {
        const text =
            resp?.response?.candidates?.[0]?.content?.parts?.[0]?.text ??
            resp?.candidates?.[0]?.content?.parts?.[0]?.text ??
            resp?.response?.candidates?.[0]?.content?.text;

        return text ?? JSON.stringify(resp, null, 2);
    } catch (err) {
        console.error("Error extracting text:", err);
        return JSON.stringify(resp, null, 2);
    }
}

app.post('/api/chat', async (req, res) => {
    try {
        const { messages, isFirst } = req.body;
        if(!Array.isArray(messages)) throw new Error('Messages must be an array');
        const contents = messages.map(msg => ({
            role: msg.role,
            parts: [{ text:msg.content }]
        }));
        const resp = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents
        });
        const text = extractText(resp);
        let result = text;
        if (isFirst) {
            // Add greeting based on Jakarta time
            const now = new Date();
            const jakartaTime = new Date(now.getTime() + (7 * 60 * 60 * 1000)); // UTC+7
            const hour = jakartaTime.getUTCHours();
            let greeting = '';
            if (hour >= 5 && hour < 12) greeting = 'Selamat pagi! ';
            else if (hour >= 12 && hour < 15) greeting = 'Selamat siang! ';
            else if (hour >= 15 && hour < 18) greeting = 'Selamat sore! ';
            else greeting = 'Selamat malam! ';
            result = greeting + text;
        }
        res.json({ result });
    }
    catch (err) {
        res.status(500).json({ error: err.message });
    }
});
