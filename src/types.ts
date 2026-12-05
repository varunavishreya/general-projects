export type CropType = 'Wheat' | 'Paddy' | 'Maize' | 'Pulses';

export type MonitoringMode = 'zero-hardware' | 'sensor';

export type RiskLevel = 'Safe' | 'Watch' | 'High Risk';

export type ActiveTab = 'overview' | 'acoustic' | 'photo' | 'history';

export interface StorageZoneConfig {
  zoneName: string;
  crop: CropType;
  state?: string;
  location: string;
  selectedDistricts?: string[];
  mode: MonitoringMode;
  nightWindowOverride: boolean;
}

export interface IndianStateSummary {
  name: string;
  code: string;
  districtCount: number;
}

export interface StateDistrictsData {
  state: string;
  code: string;
  totalDistricts: number;
  districts: string[];
  source: string;
}

export interface WeatherSnapshot {
  tempC: number;
  humidityPct: number;
  source: 'live-api' | 'simulated' | 'manual';
  locationLabel: string;
  updatedAt: string;
}

export interface SensorFeed {
  pirMotionDetected: boolean;
  pirEventsCount: number;
  lastPirAt: string | null;
  esp32Connected: boolean;
}

export interface AcousticMetrics {
  burstCount: number;
  lastBurstHz: number | null;
  lastBurstDb: number | null;
  lastBurstAt: string | null;
  baselineNoiseFloor: number;
  highFreqSpikeRatio: number;
  listening: boolean;
}

export interface ChecklistStep {
  id: string;
  title: string;
  detail: string;
  costEstimate: string;
  category: 'rodent' | 'moisture' | 'structural';
  completed: boolean;
}

export interface PhotoFinding {
  issue: string;
  severity: 'Low' | 'Moderate' | 'High';
  confidencePct: number;
  area: string;
}

export interface PhotoInspectionResult {
  status: RiskLevel;
  summary: string;
  findings: PhotoFinding[];
  recommendedSteps: string[];
  analyzedAt: string;
  imageLabel?: string;
}

export interface IncidentRecord {
  id: string;
  timestamp: string;
  triggerType: string;
  riskScore: number;
  riskLevel: RiskLevel;
  confidencePct: number;
  reason: string;
  resolved: boolean;
  grainSavedKg: number;
  moneySavedInr: number;
}

export interface RiskBreakdown {
  acousticPoints: number;
  weatherPoints: number;
  pirPoints: number;
  photoPoints: number;
  nightMultiplier: number;
}

export interface RiskAssessment {
  score: number;
  level: RiskLevel;
  rodentStatus: 'Quiet' | 'Movement Detected' | 'High Activity';
  spoilageRisk: 'Low' | 'Moderate' | 'High';
  confidencePct: number;
  headlineReason: string;
  breakdown: RiskBreakdown;
}
