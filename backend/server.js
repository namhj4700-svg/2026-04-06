// server.js
require('dotenv').config(); // .env 파일의 환경변수를 불러옴
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

// 미들웨어 설정
app.use(cors()); // React(보통 3000포트)에서 서버(5000포트)로 요청할 수 있도록 허용
app.use(express.json()); // JSON 형태의 요청 본문을 파싱

// Gemini AI 추천 API 엔드포인트
app.post('/api/recommendations', async (req, res) => {
    try {
        const { cityName, temp, condition } = req.body;
        const apiKey = process.env.GEMINI_API_KEY;

        // API 키 확인
        if (!apiKey) {
            console.error("GEMINI_API_KEY가 .env 파일에 없습니다.");
            return res.status(500).json({ error: "서버 API 키 설정 오류" });
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
        const prompt = `현재 ${cityName}의 날씨는 섭씨 ${temp}도이며 ${condition} 상태입니다. 이 날씨에 실생활에서 참고할 수 있는 유용한 숫자 기반 지수 3가지를 추천해주세요. (예: 추천 실내 온도, 불쾌지수, 체감 온도, 외출 적합도(10점 만점), 추천 레이어드 겹수, 자외선 지수 등). 창의적이고 실용적인 숫자일수록 좋습니다.`;

        // 프론트엔드에 있던 payload 로직을 백엔드로 이동
        const payload = {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: "OBJECT",
                    properties: {
                        recommendations: {
                            type: "ARRAY",
                            items: {
                                type: "OBJECT",
                                properties: {
                                    label: { type: "STRING", description: "지수 이름 (예: 추천 실내 온도)" },
                                    value: { type: "STRING", description: "숫자와 단위, 혹은 점수 (예: 24°C, 8/10, 3겹)" },
                                    reason: { type: "STRING", description: "이 숫자를 추천하는 이유 (아주 짧게)" }
                                }
                            }
                        }
                    }
                }
            }
        };

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(`Gemini API 응답 오류: ${response.status}`);
        }

        const data = await response.json();
        const parsedResult = JSON.parse(data.candidates[0].content.parts[0].text);
        
        // 프론트엔드로 분석 결과 전달
        res.json(parsedResult);

    } catch (error) {
        console.error("서버 에러:", error);
        res.status(500).json({ error: "AI 추천 데이터를 가져오는 중 오류가 발생했습니다." });
    }
});

// 서버 실행
app.listen(PORT, () => {
    console.log(`서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
    console.log(`Gemini API 키 로드 상태: ${process.env.GEMINI_API_KEY ? '성공' : '실패'}`);
});