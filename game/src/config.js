// Tunables for CORAL COAST GP: track shape, cars, rivals, physics, palette.
// Nothing here reads the network or the clock; the track is fixed data.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const TRACK_HALF = 64; // half the road width, world px
export const SAMPLES = 2600; // centerline samples around the loop
export const SEED = 20261203;

// Sunset-coast palette: bright sand, teal sea, coral kerbs, light asphalt.
export const PALETTE = {
  sand: '#f0d9a8',
  sandDark: '#e3c893',
  sea: '#2fa8a0',
  seaDeep: '#1f8a94',
  seaFoam: '#bfe8dd',
  asphalt: '#9aa0a8',
  asphaltEdge: '#7e848d',
  kerbCoral: '#ff6f61',
  kerbWhite: '#fff6e8',
  grass: '#8fce7a',
  lineWhite: '#fffbe8',
  racingLine: '#17b8a6',
  brakeZone: '#e5484d',
  boostA: '#ffd23f',
  boostB: '#ff9f1c',
  hudPanel: 'rgba(20, 28, 40, 0.72)',
  hudText: '#ffffff',
  hudAccent: '#ffd23f',
};

// Control points of the coastal loop, clockwise, y down. Sample 0 is the
// middle of the long start straight, so the grid and the finish line sit
// on straight road; the loop then has a sweeper, a tight hairpin, S-curves,
// and a rounded left end that feeds back onto the straight.
export const CONTROL_POINTS = [
  [1400, 1500],
  [2150, 1470],
  [2560, 1300],
  [2740, 980],
  [2680, 640],
  [2420, 440],
  [2070, 480],
  [1930, 790],
  [1630, 1010],
  [1250, 870],
  [1010, 1040],
  [837, 1125],
  [755, 1220],
  [730, 1343],
  [768, 1462],
  [859, 1549],
  [980, 1580],
  [1190, 1540],
];

// The six cars. The player is CORAL-1; each rival has its own top speed,
// acceleration, grip, and racing style, so the field does not drive as one.
export const DRIVERS = [
  { name: 'YOU', color: '#ff4d3d', roof: '#fff3e0', spoiler: 'wide', top: 540, accel: 400, grip: 8.0, style: 'player' },
  { name: 'MAYA', color: '#12b5a5', roof: '#e0fff8', spoiler: 'duck', top: 545, accel: 395, grip: 8.4, style: 'steady' },
  { name: 'RIZKY', color: '#ffb400', roof: '#fff3c4', spoiler: 'wing', top: 556, accel: 415, grip: 7.2, style: 'straight' },
  { name: 'SARI', color: '#8b5cf6', roof: '#efe6ff', spoiler: 'wide', top: 532, accel: 390, grip: 9.0, style: 'steady' },
  { name: 'BIMO', color: '#3b82f6', roof: '#dbeafe', spoiler: 'duck', top: 550, accel: 410, grip: 7.6, style: 'aggressive' },
  { name: 'LIA', color: '#22c55e', roof: '#dcfce7', spoiler: 'wing', top: 538, accel: 398, grip: 8.2, style: 'steady' },
];

// Boost pads sit on the racing line of straights, close to the barrier:
// grabbing one is fast but a late brake after it costs the next corner.
export const BOOST_PADS = [
  { frac: 0.06, len: 0.016 },
  { frac: 0.33, len: 0.016 },
  { frac: 0.72, len: 0.016 },
];

export const CONTRACT = 'Finish top 3 without hitting a barrier';
export const ONE_LINER = 'Gas, brake before the corner, 3 laps, beat 5 rivals.';
export const KMH = 0.42; // px/s -> km/h shown on the speedometer
