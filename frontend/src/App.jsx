import { useCallback, useEffect, useRef, useState } from 'react';
import './App.css';

const WEATHER_CODE_MAP = {
  0: { label: '맑음', icon: '☀️' },
  1: { label: '대체로 맑음', icon: '🌤️' },
  2: { label: '부분적으로 흐림', icon: '⛅' },
  3: { label: '흐림', icon: '☁️' },
  45: { label: '안개', icon: '🌫️' },
  48: { label: '서리 안개', icon: '🌫️' },
  51: { label: '이슬비', icon: '🌦️' },
  53: { label: '보통 이슬비', icon: '🌦️' },
  55: { label: '강한 이슬비', icon: '🌧️' },
  56: { label: '약한 어는 이슬비', icon: '🌧️' },
  57: { label: '강한 어는 이슬비', icon: '🌧️' },
  61: { label: '약한 비', icon: '🌦️' },
  63: { label: '비', icon: '🌧️' },
  65: { label: '강한 비', icon: '🌧️' },
  66: { label: '약한 어는 비', icon: '🌧️' },
  67: { label: '강한 어는 비', icon: '🌧️' },
  71: { label: '약한 눈', icon: '🌨️' },
  73: { label: '눈', icon: '❄️' },
  75: { label: '강한 눈', icon: '❄️' },
  77: { label: '진눈깨비', icon: '🌨️' },
  80: { label: '소나기', icon: '🌦️' },
  81: { label: '강한 소나기', icon: '🌧️' },
  82: { label: '매우 강한 소나기', icon: '⛈️' },
  85: { label: '약한 눈 소나기', icon: '🌨️' },
  86: { label: '강한 눈 소나기', icon: '❄️' },
  95: { label: '천둥번개', icon: '⛈️' },
  96: { label: '우박 가능성 있는 천둥번개', icon: '⛈️' },
  99: { label: '강한 우박을 동반한 천둥번개', icon: '⛈️' },
};

const DEFAULT_CITY = '서울';
const AUTO_REFRESH_MS = 10 * 60 * 1000;

function getWeatherDetails(code) {
  return WEATHER_CODE_MAP[code] ?? { label: '날씨 정보 없음', icon: '🌍' };
}

function formatUpdateTime(date = new Date()) {
  return date.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toFahrenheit(celsius) {
  return (celsius * 9) / 5 + 32;
}

export default function App() {
  const [searchInput, setSearchInput] = useState('');
  const [isCelsius, setIsCelsius] = useState(true);
  const [status, setStatus] = useState({
    type: 'loading',
    message: '날씨 정보를 불러오는 중입니다.',
  });
  const [weatherData, setWeatherData] = useState(null);
  const [aiStatus, setAiStatus] = useState({ type: 'idle', data: [] });
  const latestQueryRef = useRef(null);

  const showLoading = (message) => setStatus({ type: 'loading', message });
  const showError = (message) => setStatus({ type: 'error', message });

  const fetchAIRecommendations = useCallback(async (cityName, temp, condition) => {
    setAiStatus({ type: 'loading', data: [] });

    try {
      const response = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cityName, temp, condition }),
      });

      if (!response.ok) {
        throw new Error(`Recommendation request failed: ${response.status}`);
      }

      const result = await response.json();
      const recommendations = Array.isArray(result.recommendations)
        ? result.recommendations
        : [];

      if (recommendations.length === 0) {
        throw new Error('No recommendations returned');
      }

      setAiStatus({ type: 'success', data: recommendations });
    } catch (error) {
      console.error('AI recommendation error:', error);
      setAiStatus({ type: 'error', data: [] });
    }
  }, []);

  const fetchWeatherData = useCallback(async ({ latitude, longitude, cityName, countryName }) => {
    showLoading(`${cityName} 날씨를 확인하는 중입니다.`);

    latestQueryRef.current = { latitude, longitude, cityName, countryName };

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true&timezone=auto`;
      const response = await fetch(weatherUrl);

      if (!response.ok) {
        throw new Error(`Weather request failed: ${response.status}`);
      }

      const data = await response.json();
      const currentWeather = data.current_weather;

      if (!currentWeather) {
        throw new Error('Current weather data missing');
      }

      const nextWeather = {
        tempC: currentWeather.temperature,
        weatherCode: currentWeather.weathercode,
        cityName,
        countryName: countryName || '현재 위치 기준',
        lastUpdated: formatUpdateTime(),
      };

      setWeatherData(nextWeather);
      setStatus({ type: 'success', message: '' });

      const details = getWeatherDetails(nextWeather.weatherCode);
      await fetchAIRecommendations(cityName, nextWeather.tempC, details.label);
    } catch (error) {
      console.error('Weather fetch error:', error);
      showError('날씨 정보를 불러오지 못했습니다.');
      setAiStatus({ type: 'idle', data: [] });
    }
  }, [fetchAIRecommendations]);

  const searchCity = useCallback(async (query = searchInput) => {
    const trimmedQuery = query.trim();

    if (!trimmedQuery) {
      showError('도시 이름을 입력해주세요.');
      return;
    }

    showLoading(`${trimmedQuery} 지역을 찾는 중입니다.`);

    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmedQuery)}&count=1&language=ko&format=json`;
      const response = await fetch(geoUrl);

      if (!response.ok) {
        throw new Error(`Geocoding request failed: ${response.status}`);
      }

      const data = await response.json();
      const result = data.results?.[0];

      if (!result) {
        throw new Error('City not found');
      }

      await fetchWeatherData({
        latitude: result.latitude,
        longitude: result.longitude,
        cityName: result.name,
        countryName: result.country ?? '',
      });
    } catch (error) {
      console.error('Search error:', error);
      showError('입력한 도시를 찾지 못했습니다.');
    }
  }, [fetchWeatherData, searchInput]);

  const getLocationWeather = () => {
    if (!navigator.geolocation) {
      showError('브라우저에서 위치 정보를 지원하지 않습니다.');
      return;
    }

    showLoading('현재 위치를 확인하는 중입니다.');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        await fetchWeatherData({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          cityName: '현재 위치',
          countryName: '',
        });
      },
      () => {
        showError('위치 정보를 가져오지 못했습니다.');
      },
    );
  };

  useEffect(() => {
    searchCity(DEFAULT_CITY);

    const intervalId = setInterval(() => {
      if (latestQueryRef.current) {
        void fetchWeatherData(latestQueryRef.current);
      }
    }, AUTO_REFRESH_MS);

    return () => clearInterval(intervalId);
  }, [fetchWeatherData, searchCity]);

  const weatherDetails = weatherData
    ? getWeatherDetails(weatherData.weatherCode)
    : null;
  const displayTemp = weatherData
    ? isCelsius
      ? weatherData.tempC
      : toFahrenheit(weatherData.tempC)
    : 0;

  return (
    <div className="app-shell">
      <div className="aurora aurora-left" />
      <div className="aurora aurora-right" />

      <main className="weather-card">
        <header className="card-header">
          <div>
            <p className="eyebrow">Smart Weather</p>
            <h1>오늘 날씨와 AI 추천</h1>
          </div>

          <button
            type="button"
            className="unit-toggle"
            onClick={() => setIsCelsius((prev) => !prev)}
            aria-label="온도 단위 전환"
          >
            <span className={isCelsius ? 'unit active' : 'unit'}>°C</span>
            <span className={!isCelsius ? 'unit active' : 'unit'}>°F</span>
          </button>
        </header>

        <section className="search-row">
          <input
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                searchCity();
              }
            }}
            className="search-input"
            placeholder="도시 이름을 입력하세요"
          />
          <button type="button" className="primary-button" onClick={() => searchCity()}>
            검색
          </button>
          <button type="button" className="ghost-button" onClick={getLocationWeather}>
            내 위치
          </button>
        </section>

        {status.type !== 'success' && (
          <section className={`status-panel ${status.type}`}>
            {status.type === 'loading' && <div className="spinner" aria-hidden="true" />}
            <p>{status.message}</p>
          </section>
        )}

        {status.type === 'success' && weatherData && weatherDetails && (
          <section className="content-grid">
            <article className="current-weather">
              <p className="location">{weatherData.countryName}</p>
              <h2>{weatherData.cityName}</h2>
              <div className="weather-hero">
                <span className="weather-icon" aria-hidden="true">
                  {weatherDetails.icon}
                </span>
                <div>
                  <p className="temperature">
                    {Math.round(displayTemp)}
                    <span>{isCelsius ? '°C' : '°F'}</span>
                  </p>
                  <p className="condition">{weatherDetails.label}</p>
                </div>
              </div>
              <p className="updated-at">마지막 업데이트 {weatherData.lastUpdated}</p>
            </article>

            <article className="insight-panel">
              <div className="panel-heading">
                <p className="eyebrow">Gemini Insight</p>
                <h3>외출 팁과 체감 포인트</h3>
              </div>

              {aiStatus.type === 'loading' && (
                <div className="panel-state">
                  <div className="spinner small" aria-hidden="true" />
                  <p>AI가 현재 날씨를 분석하고 있습니다.</p>
                </div>
              )}

              {aiStatus.type === 'error' && (
                <div className="panel-state error-text">
                  <p>AI 추천을 불러오지 못했습니다. 백엔드 서버와 API 키를 확인해주세요.</p>
                </div>
              )}

              {aiStatus.type === 'success' && (
                <div className="recommendation-list">
                  {aiStatus.data.map((item, index) => (
                    <div className="recommendation-item" key={`${item.label}-${index}`}>
                      <div>
                        <p className="recommendation-label">{item.label}</p>
                        <p className="recommendation-reason">{item.reason}</p>
                      </div>
                      <strong className="recommendation-value">{item.value}</strong>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>
        )}
      </main>
    </div>
  );
}
