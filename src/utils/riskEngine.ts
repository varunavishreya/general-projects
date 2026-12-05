import type {
  ChecklistStep,
  CropType,
  IncidentRecord,
  RiskAssessment,
  RiskLevel,
} from '../types';

export interface RiskInputs {
  crop: CropType;
  humidityPct: number;
  tempC: number;
  burstCount: number;
  isNightWindow: boolean;
  pirMotionDetected: boolean;
  photoRiskLevel: RiskLevel | null;
  lastBurstTimeLabel?: string | null;
}

export interface AcousticFrameAnalysis {
  isBurst: boolean;
  peakHz: number;
  highFreqEnergy: number;
  lowFreqEnergy: number;
  nextBaseline: number;
  normalizedLevel: number;
}

export function isNightHours(date: Date = new Date()): boolean {
  const hour = date.getHours();
  return hour >= 22 || hour < 5;
}

export function getCropHumidityThreshold(crop: CropType): number {
  switch (crop) {
    case 'Paddy':
    case 'Maize':
      return 65;
    case 'Wheat':
    case 'Pulses':
    default:
      return 68;
  }
}

export function calculateRiskScore(input: RiskInputs): RiskAssessment {
  const nightMultiplier = input.isNightWindow ? 1.35 : 1.0;

  // Acoustic burst score
  const rawAcoustic = Math.min(45, input.burstCount * 16);
  const acousticPoints =
    input.burstCount > 0 ? Math.min(55, Math.round(rawAcoustic * nightMultiplier)) : 0;

  // Weather & spoilage score
  const safeThreshold = getCropHumidityThreshold(input.crop);
  let weatherPoints = 0;
  if (input.humidityPct >= 80) {
    weatherPoints = 38;
  } else if (input.humidityPct >= 74) {
    weatherPoints = 26;
  } else if (input.humidityPct >= safeThreshold) {
    weatherPoints = 15;
  } else if (input.humidityPct >= 58) {
    weatherPoints = 5;
  }

  if (input.tempC >= 30 && input.humidityPct >= safeThreshold) {
    weatherPoints += 8;
  }

  // Optional PIR motion sensor score
  const pirPoints = input.pirMotionDetected ? (input.isNightWindow ? 30 : 22) : 0;

  // Multimodal photo inspection score
  let photoPoints = 0;
  if (input.photoRiskLevel === 'High Risk') {
    photoPoints = 32;
  } else if (input.photoRiskLevel === 'Watch') {
    photoPoints = 18;
  }

  const score = Math.max(0, Math.min(100, acousticPoints + weatherPoints + pirPoints + photoPoints));

  let level: RiskLevel = 'Safe';
  if (score >= 70) {
    level = 'High Risk';
  } else if (score >= 35) {
    level = 'Watch';
  }

  let rodentStatus: RiskAssessment['rodentStatus'] = 'Quiet';
  if (input.burstCount >= 2 || (input.burstCount >= 1 && input.pirMotionDetected) || input.photoRiskLevel === 'High Risk') {
    rodentStatus = 'High Activity';
  } else if (input.burstCount === 1 || input.pirMotionDetected || input.photoRiskLevel === 'Watch') {
    rodentStatus = 'Movement Detected';
  }

  let spoilageRisk: RiskAssessment['spoilageRisk'] = 'Low';
  if (input.humidityPct >= 76 || (input.humidityPct >= safeThreshold && input.tempC >= 31)) {
    spoilageRisk = 'High';
  } else if (input.humidityPct >= safeThreshold) {
    spoilageRisk = 'Moderate';
  }

  // Build concise plain-English diagnosis
  const reasons: string[] = [];
  if (input.burstCount > 0) {
    const timeSuffix = input.lastBurstTimeLabel ? ` at ${input.lastBurstTimeLabel}` : '';
    const windowTag = input.isNightWindow ? ' during Night Window' : '';
    reasons.push(
      `${input.burstCount} high-frequency scratching/squeaking burst${input.burstCount > 1 ? 's' : ''} detected${timeSuffix}${windowTag}`
    );
  }
  if (input.pirMotionDetected) {
    reasons.push('motion detected near grain sacks');
  }
  if (input.humidityPct >= safeThreshold) {
    reasons.push(`${Math.round(input.humidityPct)}% humidity favours mold & insects in ${input.crop}`);
  }
  if (input.photoRiskLevel === 'High Risk' || input.photoRiskLevel === 'Watch') {
    reasons.push(`photo check flagged ${input.photoRiskLevel.toLowerCase()} storage damage`);
  }

  const headlineReason =
    reasons.length > 0
      ? reasons.join(' + ')
      : `Storage room is quiet and dry (${Math.round(input.humidityPct)}% humidity). No pest or moisture risk detected.`;

  // Confidence calculation based on multi-signal agreement
  const activeSignals =
    (input.burstCount > 0 ? 1 : 0) +
    (input.humidityPct >= safeThreshold ? 1 : 0) +
    (input.pirMotionDetected ? 1 : 0) +
    (input.photoRiskLevel && input.photoRiskLevel !== 'Safe' ? 1 : 0);

  const confidencePct =
    activeSignals === 0 ? 94 : Math.min(98, 74 + activeSignals * 7 + Math.min(6, input.burstCount * 2));

  return {
    score,
    level,
    rodentStatus,
    spoilageRisk,
    confidencePct,
    headlineReason,
    breakdown: {
      acousticPoints,
      weatherPoints,
      pirPoints,
      photoPoints,
      nightMultiplier,
    },
  };
}

/**
 * Distinguishes sudden high-frequency scratching/squeaking bursts (2 kHz - 8 kHz)
 * from steady low-frequency background hum (80 Hz - 450 Hz).
 */
export function analyzeAcousticSpectrum(
  bins: Uint8Array,
  sampleRate: number,
  previousBaseline: number
): AcousticFrameAnalysis {
  if (bins.length === 0 || sampleRate <= 0) {
    return {
      isBurst: false,
      peakHz: 0,
      highFreqEnergy: 0,
      lowFreqEnergy: 0,
      nextBaseline: previousBaseline,
      normalizedLevel: 0,
    };
  }

  const nyquist = sampleRate / 2;
  const hzPerBin = nyquist / bins.length;

  let lowSum = 0;
  let lowCount = 0;
  let highSum = 0;
  let highCount = 0;
  let peakHighVal = 0;
  let peakHighBin = 0;
  let totalSum = 0;

  for (let i = 0; i < bins.length; i++) {
    const hz = i * hzPerBin;
    const val = bins[i];
    totalSum += val;

    if (hz >= 80 && hz <= 450) {
      lowSum += val;
      lowCount++;
    } else if (hz >= 2000 && hz <= 8500) {
      highSum += val;
      highCount++;
      if (val > peakHighVal) {
        peakHighVal = val;
        peakHighBin = i;
      }
    }
  }

  const lowFreqEnergy = lowCount > 0 ? lowSum / lowCount : 0;
  const highFreqEnergy = highCount > 0 ? highSum / highCount : 0;
  const normalizedLevel = Math.min(100, Math.round((totalSum / bins.length / 255) * 180));

  // Only flag sudden high-frequency spikes that stand out above rolling high-freq floor
  // AND aren't dwarfed by a broad steady low-frequency hum.
  const spikeThreshold = Math.max(26, previousBaseline * 1.85);
  const isBurst =
    highFreqEnergy > spikeThreshold &&
    highFreqEnergy > lowFreqEnergy * 0.62 &&
    peakHighVal >= 48;

  // Slowly adapt baseline when there is no burst so steady fan/traffic noise is ignored
  const nextBaseline = isBurst
    ? previousBaseline
    : previousBaseline === 0
      ? highFreqEnergy
      : previousBaseline * 0.9 + highFreqEnergy * 0.1;

  return {
    isBurst,
    peakHz: Math.round(peakHighBin * hzPerBin),
    highFreqEnergy: Math.round(highFreqEnergy),
    lowFreqEnergy: Math.round(lowFreqEnergy),
    nextBaseline: Number(nextBaseline.toFixed(2)),
    normalizedLevel,
  };
}

export function getPreventiveChecklist(
  assessment: RiskAssessment,
  inputs: Pick<RiskInputs, 'crop' | 'humidityPct' | 'burstCount' | 'pirMotionDetected' | 'photoRiskLevel'>
): ChecklistStep[] {
  const steps: ChecklistStep[] = [];
  const hasRodentSignal =
    inputs.burstCount > 0 ||
    inputs.pirMotionDetected ||
    inputs.photoRiskLevel === 'High Risk' ||
    inputs.photoRiskLevel === 'Watch';
  const hasMoistureSignal = inputs.humidityPct >= getCropHumidityThreshold(inputs.crop);

  if (hasRodentSignal) {
    steps.push(
      {
        id: 'seal-door-gap',
        title: 'Patch bottom door gap with wire mesh',
        detail: 'Nail or wedge galvanized wire mesh or tin strip along the bottom 2 inches of the storage door and drain vents.',
        costEstimate: '₹40 – ₹80',
        category: 'rodent',
        completed: false,
      },
      {
        id: 'neem-turmeric-barrier',
        title: 'Spread dried neem leaves & turmeric barrier',
        detail: 'Place crushed dried neem leaves and turmeric powder along wall corners and sack base edges as a safe natural repellent.',
        costEstimate: '₹0 – ₹20',
        category: 'rodent',
        completed: false,
      }
    );
  }

  if (hasMoistureSignal || inputs.photoRiskLevel === 'High Risk') {
    steps.push(
      {
        id: 'elevate-sacks',
        title: 'Elevate grain sacks on wooden planks',
        detail: `Raise ${inputs.crop} sacks at least 6 inches off the floor using dry wooden dunnage or bamboo pallets, and leave a 1-foot gap from damp walls.`,
        costEstimate: '₹0 (reusable planks)',
        category: 'moisture',
        completed: false,
      },
      {
        id: 'midday-ventilation',
        title: 'Air room during dry midday hours',
        detail: 'Open upper vents between 11 AM and 3 PM when outside air is driest; keep doors tightly shut after sunset.',
        costEstimate: 'Free',
        category: 'moisture',
        completed: false,
      }
    );
  }

  if (inputs.photoRiskLevel === 'Watch' || inputs.photoRiskLevel === 'High Risk') {
    steps.push({
      id: 'rebag-damaged-sack',
      title: 'Re-bag torn sack & sweep spilled grain',
      detail: 'Transfer grain from chewed sacks into intact double-stitched bags and sweep up spilled kernels that attract more rodents.',
      costEstimate: '₹25 per sack',
      category: 'structural',
      completed: false,
    });
  }

  if (steps.length === 0) {
    steps.push(
      {
        id: 'routine-pallet-check',
        title: 'Keep sacks 1 foot away from walls',
        detail: 'Ensure clean walking space around all stacks so you can spot droppings or damp spots early.',
        costEstimate: 'Free',
        category: 'structural',
        completed: false,
      },
      {
        id: 'routine-neem-refresh',
        title: 'Refresh dried neem leaves every 15 days',
        detail: 'Mix sun-dried neem leaves on top of stored sacks to keep weevils and borers away without chemical sprays.',
        costEstimate: 'Free',
        category: 'rodent',
        completed: false,
      }
    );
  }

  return steps;
}

export function estimateSavings(incidents: IncidentRecord[]): {
  totalGrainSavedKg: number;
  totalMoneySavedInr: number;
  resolvedCount: number;
} {
  return incidents.reduce(
    (acc, item) => {
      acc.totalGrainSavedKg += item.grainSavedKg;
      acc.totalMoneySavedInr += item.moneySavedInr;
      if (item.resolved) acc.resolvedCount += 1;
      return acc;
    },
    { totalGrainSavedKg: 0, totalMoneySavedInr: 0, resolvedCount: 0 }
  );
}
