import React, { useState, useEffect, useRef, useCallback } from 'react';

// WMO 날씨 코드를 아이콘과 설명으로 매핑하는 함수 (한국어)
const getWeatherDetails = (code) => {
    const weatherMap = {
        0: { text: '맑음', icon: '☀️' },
        1: { text: '대체로 맑음', icon: '🌤️' },
        2: { text: '부분적으로 흐림', icon: '⛅' },
        3: { text: '흐림', icon: '☁️' },
        45: { text: '안개', icon: '🌫️' },
        48: { text: '결빙 안개', icon: '🌫️' },
        51: { text: '가벼운 이슬비', icon: '🌧️' },
        53: { text: '이슬비', icon: '🌧️' },
        55: { text: '강한 이슬비', icon: '🌧️' },
        56: { text: '가벼운 어는 이슬비', icon: '🌧️' },
        57: { text: '어는 이슬비', icon: '🌧️' },
        61: { text: '가벼운 비', icon: '☔' },
        63: { text: '비', icon: '☔' },
        65: { text: '강한 비', icon: '☔' },
        66: { text: '가벼운 어는 비', icon: '☔' },
        67: { text: '어는 비', icon: '☔' },
        71: { text: '가벼운 눈', icon: '🌨️' },
        73: { text: '눈', icon: '🌨️' },
        75: { text: '강한 눈', icon: '❄️' },
        77: { text: '싸락눈', icon: '🌨️' },
        80: { text: '가벼운 소나기', icon: '🌦️' },
        81: { text: '소나기', icon: '🌦️' },
        82: { text: '강한 소나기', icon: '🌧️' },
        85: { text: '가벼운 눈보라', icon: '🌨️' },
        86: { text: '강한 눈보라', icon: '❄️' },
        95: { text: '뇌우', icon: '⛈️' },
        96: { text: '약한 우박을 동반한 뇌우', icon: '⛈️' },
        99: { text: '강한 우박을 동반한 뇌우', icon: '⛈️' },
    };
    return weatherMap[code] || { text: '알 수 없음', icon: '❓' };
};

export default function App() {
    // 상태 변수
    const [isCelsius, setIsCelsius] = useState(true);
    const [searchInput, setSearchInput] = useState("");
    const [appStatus, setAppStatus] = useState({ state: 'loading', message: '날씨 정보를 불러오는 중...' }); 
    
    const [weatherData, setWeatherData] = useState(null); 
    const [aiStatus, setAiStatus] = useState({ state: 'idle', data: null }); 
    
    // 자동 업데이트 및 위치 정보를 위한 Ref
    const currentQueryData = useRef({ lat: null, lon: null, name: null, country: null });

    const showLoading = (message) => setAppStatus({ state: 'loading', message });
    const showError = (message) => {
        setAppStatus({ state: 'error', message });
        setTimeout(() => {
            setAppStatus(prev => prev.state === 'error' ? { ...prev, state: 'idle' } : prev);
        }, 3000);
    };

    // --- 백엔드 서버 호출 로직 ---
    const fetchAIRecommendations = useCallback(async (cityName, temp, condition) => {
        setAiStatus({ state: 'loading', data: null });

        const callBackendAPI = async () => {
            // 로컬에 띄운 백엔드 서버 주소
            const url = `http://localhost:5000/api/recommendations`;
            
            const payload = {
                cityName: cityName,
                temp: temp,
                condition: condition
            };

            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) throw new Error("Backend API Request Failed");
            // 백엔드에서 이미 JSON 파싱을 해서 보내주므로 바로 리턴
            return await response.json(); 
        };

        const fetchWithRetry = async (retries = 5) => {
            const delays = [1000, 2000, 4000, 8000, 16000];
            for (let i = 0; i < retries; i++) {
                try {
                    return await callBackendAPI();
                } catch (error) {
                    if (i === retries - 1) throw error;
                    await new Promise(res => setTimeout(res, delays[i]));
                }
            }
        };

        try {
            const aiData = await fetchWithRetry();
            if (aiData && aiData.recommendations) {
                setAiStatus({ state: 'success', data: aiData.recommendations });
            } else {
                setAiStatus({ state: 'error', data: null });
            }
        } catch (error) {
            console.error("AI Error:", error);
            setAiStatus({ state: 'error', data: null });
        }
    }, []);


    // --- 날씨 데이터 호출 로직 ---
    const fetchWeatherData = useCallback(async (lat, lon, cityName, countryName) => {
        try {
            showLoading("날씨 업데이트 중...");
            
            currentQueryData.current = { lat, lon, name: cityName, country: countryName };
            
            const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&timezone=auto`;
            const response = await fetch(weatherUrl);
            const data = await response.json();

            if (data.current_weather) {
                const now = new Date();
                const timeString = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
                
                const weatherInfoObj = {
                    tempC: data.current_weather.temperature,
                    code: data.current_weather.weathercode,
                    cityName,
                    countryName: countryName || "위치 기반",
                    lastUpdated: timeString
                };

                setWeatherData(weatherInfoObj);
                setAppStatus({ state: 'success', message: '' });

                const details = getWeatherDetails(weatherInfoObj.code);
                fetchAIRecommendations(cityName, weatherInfoObj.tempC, details.text);

            } else {
                showError("날씨 정보를 가져오지 못했습니다.");
            }
        } catch (error) {
            showError("네트워크 오류가 발생했습니다.");
            console.error(error);
        }
    }, [fetchAIRecommendations]);


    // --- 검색 로직 ---
    const searchCity = async (query = searchInput) => {
        const trimmedQuery = query.trim();
        if (!trimmedQuery) return;

        showLoading(`"${trimmedQuery}" 검색 중...`);
        
        try {
            const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmedQuery)}&count=1&language=ko&format=json`;
            const response = await fetch(geoUrl);
            const data = await response.json();

            if (data.results && data.results.length > 0) {
                const result = data.results[0];
                fetchWeatherData(result.latitude, result.longitude, result.name, result.country || "");
            } else {
                showError("도시를 찾을 수 없습니다.");
            }
        } catch (error) {
            showError("검색 중 오류가 발생했습니다.");
            console.error(error);
        }
    };

    const getLocationWeather = () => {
        if (navigator.geolocation) {
            showLoading("위치 정보를 가져오는 중...");
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = position.coords.latitude;
                    const lon = position.coords.longitude;
                    fetchWeatherData(lat, lon, "내 위치", "");
                },
                (error) => {
                    showError("위치 접근이 거부되었거나 오류가 발생했습니다.");
                }
            );
        } else {
            showError("이 브라우저는 위치 정보를 지원하지 않습니다.");
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            searchCity();
        }
    };

    // --- 초기 진입 및 자동 업데이트 설정 ---
    useEffect(() => {
        searchCity("서울"); 
        
        const intervalId = setInterval(() => {
            const { lat, lon, name, country } = currentQueryData.current;
            if (lat && lon) {
                fetchWeatherData(lat, lon, name, country);
            }
        }, 600000); 

        return () => clearInterval(intervalId);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps


    // --- 렌더링 헬퍼 ---
    const displayTemp = weatherData ? (isCelsius ? weatherData.tempC : (weatherData.tempC * 9/5) + 32) : 0;
    const weatherDetails = weatherData ? getWeatherDetails(weatherData.code) : null;

    return (
        <div className="bg-gradient-to-br from-blue-500 to-purple-600 min-h-screen flex items-center justify-center p-4 font-sans text-white">
            <style>{`
                .weather-card { transition: all 0.3s ease; }
                .fade-in { animation: fadeIn 0.5s ease-in-out; }
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateY(10px); }
                    to { opacity: 1; transform: translateY(0); }
                }
            `}</style>

            <div className="bg-white/20 backdrop-blur-lg rounded-3xl p-6 md:p-8 w-full max-w-md shadow-2xl weather-card border border-white/30">
                
                {/* 헤더 영역 */}
                <div className="flex justify-between items-center mb-6">
                    <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>
                        날씨
                    </h1>
                    <div className="flex bg-white/30 rounded-full p-1 cursor-pointer" onClick={() => setIsCelsius(!isCelsius)}>
                        <div className={`px-3 py-1 rounded-full font-bold text-sm transition-colors ${isCelsius ? 'bg-white text-blue-600' : 'text-white'}`}>°C</div>
                        <div className={`px-3 py-1 rounded-full font-bold text-sm transition-colors ${!isCelsius ? 'bg-white text-blue-600' : 'text-white'}`}>°F</div>
                    </div>
                </div>

                {/* 검색 영역 */}
                <div className="flex gap-2 mb-6">
                    <div className="relative flex-grow">
                        <input 
                            type="text" 
                            placeholder="도시 이름 검색..." 
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            className="w-full bg-white/20 border border-white/30 rounded-xl py-3 px-4 text-white placeholder-white/70 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all"
                        />
                    </div>
                    <button onClick={() => searchCity()} className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl px-4 py-3 transition-colors flex items-center justify-center" aria-label="검색">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    </button>
                    <button onClick={getLocationWeather} className="bg-white/20 hover:bg-white/30 border border-white/30 text-white rounded-xl px-4 py-3 transition-colors flex items-center justify-center tooltip" title="현재 위치" aria-label="내 위치">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
                    </button>
                </div>

                {/* 상태 메시지 (로딩, 에러 등) */}
                {(appStatus.state === 'loading' || appStatus.state === 'error') && (
                    <div className="text-center py-4">
                        {appStatus.state === 'loading' && (
                            <div className="w-8 h-8 border-4 border-white/30 border-t-white rounded-full animate-spin mx-auto mb-2"></div>
                        )}
                        <p className={`font-medium ${appStatus.state === 'error' ? 'text-red-200' : 'text-white/90'}`}>
                            {appStatus.message}
                        </p>
                    </div>
                )}

                {/* 날씨 정보 표시 영역 */}
                {appStatus.state === 'success' && weatherData && weatherDetails && (
                    <div className="fade-in text-center py-4">
                        <h2 className="text-3xl font-extrabold mb-1">{weatherData.cityName}</h2>
                        <p className="text-white/80 text-sm mb-6">{weatherData.countryName}</p>
                        
                        <div className="flex flex-col items-center justify-center">
                            <div className="text-8xl mb-4 filter drop-shadow-lg">{weatherDetails.icon}</div>
                            <div className="flex items-start justify-center">
                                <span className="text-6xl font-black tracking-tighter">{Math.round(displayTemp)}</span>
                                <span className="text-2xl font-bold mt-2 ml-1">{isCelsius ? '°C' : '°F'}</span>
                            </div>
                            <p className="text-xl font-medium mt-2 capitalize text-white/90 bg-black/20 px-4 py-1 rounded-full">{weatherDetails.text}</p>
                        </div>
                        
                        {/* AI 추천 영역 */}
                        <div className="mt-6 bg-white/10 rounded-2xl p-4 text-left border border-white/20 relative shadow-inner">
                            <div className="flex items-center gap-2 mb-3">
                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-yellow-300"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                                <h3 className="text-sm font-bold text-yellow-50">Gemini 맞춤 날씨 지수</h3>
                            </div>
                            
                            {aiStatus.state === 'loading' && (
                                <div className="text-center py-4">
                                    <div className="w-5 h-5 border-[3px] border-white/30 border-t-white rounded-full animate-spin mx-auto mb-3"></div>
                                    <p className="text-xs text-white/80 font-medium">AI가 날씨를 분석해 유용한 지수를 계산 중입니다...</p>
                                </div>
                            )}

                            {aiStatus.state === 'success' && aiStatus.data && (
                                <div className="flex flex-col gap-2 fade-in">
                                    {aiStatus.data.map((rec, idx) => (
                                        <div key={idx} className="bg-black/20 hover:bg-black/30 transition-colors rounded-xl p-3 flex items-center justify-between border border-white/5">
                                            <div className="pr-2 flex-grow">
                                                <div className="text-sm font-semibold text-white/90">{rec.label}</div>
                                                <div className="text-[11px] text-white/60 mt-0.5 leading-tight">{rec.reason}</div>
                                            </div>
                                            <div className="text-xl font-black text-yellow-300 ml-2 whitespace-nowrap">{rec.value}</div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {aiStatus.state === 'error' && (
                                <div className="text-sm text-red-200 text-center py-2 bg-red-900/20 rounded-lg">
                                    AI 추천 데이터를 불러오지 못했습니다. 백엔드 서버가 켜져 있는지 확인해 주세요.
                                </div>
                            )}
                        </div>

                        <div className="mt-8 pt-4 border-t border-white/20 text-white/70 text-sm flex justify-center items-center gap-1">
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                            마지막 업데이트: <span>{weatherData.lastUpdated}</span>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}