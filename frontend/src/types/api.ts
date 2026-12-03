/** Tipos compartidos sincronizados con docs/CONTRATOS_API.md y routers FastAPI (Emiliano) */

export type UserRole = 'administrador' | 'tecnico' | 'analista' | 'consulta';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
}

export interface ProfileResponse {
  user: User;
  permissions: string[];
}

export interface Station {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  location_reference?: string | null;
  latitude: number;
  longitude: number;
  elevation_msnm: number;
  is_active: boolean;
}

export interface StudyPolygon {
  id: number;
  name: string;
  description?: string | null;
  geojson_coordinates: [number, number][];
  created_by?: number | null;
  created_at?: string;
}

export interface PollutantThreshold {
  id: number;
  pollutant_code: string;
  display_name: string;
  default_unit: string;
  min_valid: number;
  max_valid: number;
  good_limit: number;
  moderate_limit: number;
  unhealthy_limit: number;
  critical_limit: number;
}

export interface PollutantReadingItem {
  id: number;
  station_id: number;
  station_code?: string | null;
  station_name?: string | null;
  pollutant_code: string;
  value: number;
  unit: string;
  risk_category?: string;
  recorded_at: string;
  recorded_by?: number | null;
}

export interface WeatherReadingItem {
  id: number;
  station_id: number;
  station_code?: string | null;
  temperature_c: number;
  wind_speed_ms: number;
  wind_speed_kmh?: number;
  wind_direction_deg: number;
  cardinal_direction?: string | null;
  recorded_at: string;
}

export interface MeasuredStationNode {
  station_id: number;
  code: string;
  name: string;
  longitude: number;
  latitude: number;
  elevation_msnm: number;
  measured_value: number;
  is_measured: boolean;
}

export interface CriticalAnalysisSummary {
  max_value: number;
  min_value: number;
  arithmetic_mean: number;
  spatial_mean_integral: number;
  hotspot_lon: number;
  hotspot_lat: number;
  max_gradient_magnitude: number;
}

export interface InterpolationSurfaceResponse {
  pollutant: string;
  unit: string;
  method: 'idw' | 'kriging';
  grid_lon: number[][];
  grid_lat: number[][];
  elevation_z: number[][];
  estimated_concentration: number[][];
  measured_stations: MeasuredStationNode[];
  critical_analysis: CriticalAnalysisSummary;
}

export interface WindVectorNode {
  station_code: string;
  station_name: string;
  longitude: number;
  latitude: number;
  temperature_c: number;
  wind_speed_ms: number;
  wind_direction_deg: number;
  u: number;
  v: number;
}

export interface TemporalPoint {
  period: string;
  samples: number;
  min_value: number;
  max_value: number;
  avg_value: number;
}

export interface TemporalAggregationResponse {
  pollutant_code: string;
  unit?: string;
  granularity: 'day' | 'week' | 'month' | 'year';
  series: TemporalPoint[];
}

export interface CompareDatesStationRow {
  station_code: string;
  station_name: string;
  period_a: {
    code: string;
    name: string;
    samples: number;
    min_val: number;
    avg_val: number;
    max_val: number;
  } | null;
  period_b: {
    code: string;
    name: string;
    samples: number;
    min_val: number;
    avg_val: number;
    max_val: number;
  } | null;
  delta_avg_percent: number | null;
}

export interface CompareDatesResponse {
  pollutant_code: string;
  station_comparison: CompareDatesStationRow[];
}

export interface WeatherCorrelationRecord {
  station_code: string;
  station_name: string;
  recorded_at: string;
  pollutant_value: number;
  unit: string;
  temperature_c: number;
  wind_speed_ms: number;
  wind_direction_deg: number;
  cardinal_direction: string;
}

export interface WeatherCorrelationResponse {
  pollutant_code: string;
  sample_count: number;
  pearson_temp_vs_concentration: number | null;
  pearson_wind_speed_vs_concentration: number | null;
  records: WeatherCorrelationRecord[];
}

export interface StationReportRow {
  rank: number;
  station_id: number;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  elevation_msnm: number;
  pollutant_code: string;
  unit: string;
  samples: number;
  min_value: number;
  max_value: number;
  avg_value: number;
  risk_category: string;
}

export interface PollutantReportRow {
  pollutant_code: string;
  display_name: string;
  unit: string;
  samples: number;
  min_value: number;
  max_value: number;
  avg_value: number;
  peak_risk_category: string;
  peak_station_code: string | null;
  peak_station_name: string | null;
  peak_recorded_at: string;
}

export interface StationHistoryResponse {
  station: Station;
  pollutant_summary: {
    pollutant_code: string;
    count: number;
    min_value: number;
    max_value: number;
    avg_value: number;
  }[];
  recent_pollutant_readings: PollutantReadingItem[];
  recent_weather_readings: WeatherReadingItem[];
}

export interface TerrainData {
  source: string;
  grid_lon: number[][];
  grid_lat: number[][];
  elevation_z: number[][];
  stations: Pick<Station, 'id' | 'name' | 'code' | 'longitude' | 'latitude' | 'elevation_msnm'>[];
}
