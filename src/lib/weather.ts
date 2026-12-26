/**
 * 天气工具：浏览器定位 + Open-Meteo（免费、无需 key）
 * 定位失败回退到深圳罗湖。所有请求在前端直连 Open-Meteo。
 */

export interface WeatherNow {
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  dewPoint: number;
  precipitation: number;
  cloudCover: number;
  pressure: number;
  visibility: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  weatherCode: number;
  isDay: boolean;
  time: string;
}

export interface WeatherHour {
  time: string;
  temp: number;
  apparent: number;
  humidity: number;
  rainChance: number;
  code: number;
}

export interface WeatherDay {
  date: string;
  code: number;
  max: number;
  min: number;
  precipitation: number;
  rainChance: number;
  uvIndex: number;
  sunrise: string;
  sunset: string;
  windMax: number;
}

export interface WeatherData {
  lat: number;
  lon: number;
  place: string;
  current: WeatherNow;
  hourly: WeatherHour[];
  daily: WeatherDay[];
}

/** 风向角度 → 中文方位 */
export function windDirectionText(deg: number): string {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return dirs[Math.round(deg / 45) % 8];
}

/** 根据当前气温 / 天气生成一句关心人的话 */
export function caringNote(temp: number, code: number): string {
  const rainy = [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code);
  if (temp <= 5) return '今天很冷，记得穿厚一点，别冻着啦。';
  if (temp <= 10) return '今天温度较低，多穿一点衣服哦。';
  if (temp <= 15) return '有点凉，出门带件外套会更舒服。';
  if (temp >= 33) return '今天很热，注意防暑，多喝水呀。';
  if (temp >= 28) return '天气有点热，记得补水、做好防晒。';
  if (rainy) return '今天可能下雨，出门别忘了带伞。';
  return '天气刚刚好，祝你有愉快的一天。';
}

/** 深圳罗湖（回退坐标） */
export const FALLBACK_LOCATION = { lat: 22.55, lon: 114.13, place: '深圳 · 罗湖' };

/** WMO 天气码 → 中文描述 + 图标 */
export function describeWeather(code: number): { text: string; icon: string } {
  const table: Record<number, { text: string; icon: string }> = {
    0: { text: '晴', icon: '☀️' },
    1: { text: '大部晴朗', icon: '🌤️' },
    2: { text: '多云', icon: '⛅' },
    3: { text: '阴', icon: '☁️' },
    45: { text: '雾', icon: '🌫️' },
    48: { text: '冻雾', icon: '🌫️' },
    51: { text: '小毛毛雨', icon: '🌦️' },
    53: { text: '毛毛雨', icon: '🌦️' },
    55: { text: '大毛毛雨', icon: '🌧️' },
    56: { text: '冻毛毛雨', icon: '🌧️' },
    57: { text: '强冻毛毛雨', icon: '🌧️' },
    61: { text: '小雨', icon: '🌧️' },
    63: { text: '中雨', icon: '🌧️' },
    65: { text: '大雨', icon: '🌧️' },
    66: { text: '冻雨', icon: '🌧️' },
    67: { text: '强冻雨', icon: '🌧️' },
    71: { text: '小雪', icon: '🌨️' },
    73: { text: '中雪', icon: '🌨️' },
    75: { text: '大雪', icon: '❄️' },
    77: { text: '雪粒', icon: '❄️' },
    80: { text: '小阵雨', icon: '🌦️' },
    81: { text: '阵雨', icon: '🌧️' },
    82: { text: '强阵雨', icon: '⛈️' },
    85: { text: '小阵雪', icon: '🌨️' },
    86: { text: '强阵雪', icon: '❄️' },
    95: { text: '雷阵雨', icon: '⛈️' },
    96: { text: '雷阵雨伴冰雹', icon: '⛈️' },
    99: { text: '强雷阵雨伴冰雹', icon: '⛈️' },
  };
  return table[code] ?? { text: '未知天气', icon: '🌡️' };
}

/** 通过 IP 定位（服务端接口，规避浏览器混合内容/CORS 问题） */
async function locateByIp(): Promise<{ lat: number; lon: number; place: string } | null> {
  try {
    const res = await fetch('/api/geo', { cache: 'no-store' });
    const data = await res.json();
    if (data.available && typeof data.lat === 'number') {
      return { lat: data.lat, lon: data.lon, place: data.place || '当前位置' };
    }
  } catch {
    /* 继续回退 */
  }
  return null;
}

/**
 * 定位优先级：浏览器精确定位 → IP 定位 → 默认深圳罗湖
 */
export function getLocation(): Promise<{ lat: number; lon: number; place: string }> {
  return new Promise((resolve) => {
    const finishByIp = async () => {
      const byIp = await locateByIp();
      resolve(byIp ?? FALLBACK_LOCATION);
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      void finishByIp();
      return;
    }
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      void finishByIp();
    }, 6000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          place: '当前位置',
        });
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        void finishByIp();
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 10 * 60 * 1000 }
    );
  });
}

/** 拉取指定坐标的天气（当前 + 逐小时 + 未来 7 天） */
export async function fetchWeather(lat: number, lon: number, place: string): Promise<WeatherData> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation,weather_code,cloud_cover,pressure_msl,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day',
    hourly:
      'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,weather_code',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,uv_index_max,sunrise,sunset,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: '7',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
  if (!res.ok) throw new Error('天气服务暂时不可用');
  const data = await res.json();

  // 逐小时：从当前时刻往后取 24 条
  const nowHour = data.current?.time?.slice(0, 13) ?? '';
  const found = (data.hourly?.time ?? []).findIndex((t: string) => t.slice(0, 13) === nowHour);
  const startIdx = found >= 0 ? found : 0;
  const hourly: WeatherHour[] = (data.hourly?.time ?? [])
    .slice(startIdx, startIdx + 24)
    .map((t: string, i: number) => {
      const idx = startIdx + i;
      return {
        time: t.slice(11, 16),
        temp: Math.round(data.hourly.temperature_2m[idx]),
        apparent: Math.round(data.hourly.apparent_temperature[idx]),
        humidity: data.hourly.relative_humidity_2m[idx],
        rainChance: data.hourly.precipitation_probability[idx] ?? 0,
        code: data.hourly.weather_code[idx],
      };
    });

  const daily: WeatherDay[] = (data.daily?.time ?? []).map((date: string, i: number) => ({
    date,
    code: data.daily.weather_code[i],
    max: Math.round(data.daily.temperature_2m_max[i]),
    min: Math.round(data.daily.temperature_2m_min[i]),
    precipitation: data.daily.precipitation_sum[i] ?? 0,
    rainChance: data.daily.precipitation_probability_max[i] ?? 0,
    uvIndex: data.daily.uv_index_max[i] ?? 0,
    sunrise: data.daily.sunrise[i] ?? '',
    sunset: data.daily.sunset[i] ?? '',
    windMax: Math.round(data.daily.wind_speed_10m_max[i] ?? 0),
  }));

  return {
    lat,
    lon,
    place,
    current: {
      temperature: Math.round(data.current.temperature_2m),
      apparentTemperature: Math.round(data.current.apparent_temperature),
      humidity: data.current.relative_humidity_2m,
      dewPoint: Math.round(data.current.dew_point_2m),
      precipitation: data.current.precipitation ?? 0,
      cloudCover: data.current.cloud_cover ?? 0,
      pressure: Math.round(data.current.pressure_msl ?? 0),
      visibility: Math.round(data.current.visibility ?? 0),
      windSpeed: Math.round(data.current.wind_speed_10m ?? 0),
      windDirection: Math.round(data.current.wind_direction_10m ?? 0),
      windGusts: Math.round(data.current.wind_gusts_10m ?? 0),
      weatherCode: data.current.weather_code,
      isDay: data.current.is_day === 1,
      time: data.current.time,
    },
    hourly,
    daily,
  };
}
