// Top 3 Horse-Race Variants (A / B / C) + 10 Atomic Lab Mix-and-Match Switches

export const VARIANTS = {
  A: {
    id: 'A',
    fleetSize: 2000,
    matrixCols: 100,
    matrixRows: 20,
    outerScouts: 0,
    squadCount: 40, // 10x4 grid of squads (each 10 cols x 5 rows = 50 ships)
    squadCols: 10,
    squadRows: 4,
    shipSpacingX: 24,
    shipSpacingY: 34,
    shipLength: 12,
    shipWidth: 4,
    fuelRadius: 9.0,
    hullRadius: 12.0,
    aoeRadius: 34,
    cloudMaxRadius: 80,
    cellSize: 90,
    dropletSpeeds: [380, 680, 1220],
    dropletTurnRate: 0, // pure polyline
    haloMax: 3,
    haloRegenPerSec: 1 / 1.5,
    haloKillRefund: 1 / 3,
    haloChainRefundThreshold: 0,
    aheadThreeSpeed: 65,
    aheadFourSpeed: 680,
    aheadFourEscapeDuration: 7.5,
    deepSeaTime: 18.0,
    deepSeaLimitMode: 'SLOTS', // 3 simultaneous sync slots
    deepSeaSlots: 3,
    deepSeaQuota: 9999,
    railgunSlowFactor: 0.6,
    escapeRadius: 3600,
    defaultZoomDroplet: 0.72,
    defaultZoomFleet: 0.34,
    // Lab Flags
    purePolyline: true,
    aimMagnetDeg: 4.0,
    hologramFleetTheme: true,
    staleGhostFog: false,
    opticalRecognition: false,
    commandBrush: false,
    heroFlagships: false,
    openingFragmentGame: false,
    sunBacklight: false,
    mosesSplitParry: false,
    silverDragonShrapnel: false,
  },

  B: {
    id: 'B',
    fleetSize: 120,
    matrixCols: 11,
    matrixRows: 10,
    outerScouts: 10,
    squadCount: 6,
    squadCols: 3,
    squadRows: 2,
    shipSpacingX: 185,
    shipSpacingY: 165,
    shipLength: 82,
    shipWidth: 22,
    fuelRadius: 32,
    hullRadius: 42,
    aoeRadius: 215,
    cloudMaxRadius: 250,
    cellSize: 220,
    dropletSpeeds: [520, 920, 1650],
    dropletTurnRate: 0, // pure polyline
    haloMax: 6,
    haloRegenPerSec: 2.5,
    haloKillRefund: 0,
    haloChainRefundThreshold: 0,
    aheadThreeSpeed: 145,
    aheadFourSpeed: 880,
    aheadFourEscapeDuration: 6.5,
    deepSeaTime: 18.0,
    deepSeaLimitMode: 'QUOTA', // 28 deep-sea fluid charges
    deepSeaSlots: 99,
    deepSeaQuota: 28,
    railgunSlowFactor: 0.5,
    escapeRadius: 3600,
    defaultZoomDroplet: 0.52,
    defaultZoomFleet: 0.30,
    // Lab Flags
    purePolyline: true,
    aimMagnetDeg: 3.0,
    hologramFleetTheme: false,
    staleGhostFog: true,
    opticalRecognition: true,
    commandBrush: false,
    heroFlagships: false,
    openingFragmentGame: false,
    sunBacklight: false,
    mosesSplitParry: false,
    silverDragonShrapnel: false,
  },

  C: {
    id: 'C',
    fleetSize: 1000,
    matrixCols: 50,
    matrixRows: 20,
    outerScouts: 0,
    squadCount: 20, // 10x2 or 20 columns
    squadCols: 10,
    squadRows: 2,
    shipSpacingX: 44,
    shipSpacingY: 42,
    shipLength: 24,
    shipWidth: 7,
    fuelRadius: 14.5,
    hullRadius: 18.5,
    aoeRadius: 56,
    cloudMaxRadius: 115,
    cellSize: 120,
    dropletSpeeds: [420, 760, 1340],
    dropletTurnRate: 1.65, // smooth micro-drift + snap turn contrast
    haloMax: 3,
    haloRegenPerSec: 1 / 1.8,
    haloKillRefund: 0,
    haloChainRefundThreshold: 6, // 6+ kills on one segment refunds 1 halo
    aheadThreeSpeed: 88,
    aheadFourSpeed: 740,
    aheadFourEscapeDuration: 7.5,
    deepSeaTime: 18.0,
    deepSeaLimitMode: 'BANDWIDTH', // regenerating CP
    deepSeaSlots: 99,
    deepSeaQuota: 9999,
    railgunSlowFactor: 0.55,
    escapeRadius: 3600,
    defaultZoomDroplet: 0.62,
    defaultZoomFleet: 0.32,
    // Lab Flags
    purePolyline: false,
    aimMagnetDeg: 3.5,
    hologramFleetTheme: false,
    staleGhostFog: false,
    opticalRecognition: false,
    commandBrush: true,
    heroFlagships: true,
    openingFragmentGame: true,
    sunBacklight: true,
    mosesSplitParry: true,
    silverDragonShrapnel: true,
  },
};

export const LAB_FLAG_KEYS = [
  'purePolyline',
  'hologramFleetTheme',
  'staleGhostFog',
  'opticalRecognition',
  'commandBrush',
  'heroFlagships',
  'openingFragmentGame',
  'sunBacklight',
  'mosesSplitParry',
  'silverDragonShrapnel',
];

export function resolveVariantSpec(baseId = 'A', overrides = null) {
  const base = VARIANTS[baseId] || VARIANTS.A;
  const spec = { ...base, dropletSpeeds: [...base.dropletSpeeds] };
  if (overrides) {
    for (const k of LAB_FLAG_KEYS) {
      if (typeof overrides[k] === 'boolean') {
        spec[k] = overrides[k];
      }
    }
  }
  spec.dropletTurnRate = spec.purePolyline ? 0 : 1.65;
  return spec;
}
