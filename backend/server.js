require('dotenv').config();

const express = require('express');
const cors = require('cors');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/recommendations', async (req, res) => {
  const { cityName, temp, condition } = req.body ?? {};

  if (!cityName || temp === undefined || !condition) {
    return res.status(400).json({
      error: 'cityName, temp, condition 값이 모두 필요합니다.',
    });
  }

  if (!GEMINI_API_KEY) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY가 설정되지 않았습니다.',
    });
  }

  const prompt = [
    `${cityName}의 현재 기온은 ${temp}도이고 날씨는 ${condition}입니다.`,
    '외출 준비에 도움이 되는 숫자 기반 추천 3가지를 JSON으로 만들어 주세요.',
    '각 추천 항목은 label, value, reason 필드를 가져야 합니다.',
    '예시: 옷차림 권장 온도, 자외선 대비 점수, 우산 필요도.',
    'reason은 한 문장으로 짧고 실용적으로 작성해 주세요.',
  ].join(' ');

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          recommendations: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                label: { type: 'STRING' },
                value: { type: 'STRING' },
                reason: { type: 'STRING' },
              },
              required: ['label', 'value', 'reason'],
            },
          },
        },
        required: ['recommendations'],
      },
    },
  };

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gemini API error:', errorText);
      return res.status(502).json({
        error: 'Gemini API 호출에 실패했습니다.',
      });
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
      return res.status(502).json({
        error: 'Gemini 응답 형식이 올바르지 않습니다.',
      });
    }

    const parsed = JSON.parse(text);
    const recommendations = Array.isArray(parsed.recommendations)
      ? parsed.recommendations
      : [];

    return res.json({ recommendations });
  } catch (error) {
    console.error('Recommendation server error:', error);
    return res.status(500).json({
      error: 'AI 추천을 생성하는 중 오류가 발생했습니다.',
    });
  }
});

app.listen(PORT, () => {
  console.log(`Backend server listening on http://localhost:${PORT}`);
});
