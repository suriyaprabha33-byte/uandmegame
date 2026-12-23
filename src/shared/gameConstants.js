export const GAME_CONFIG = {
  TITLE: 'CRICKET AUCTION ARENA',
  STARTING_BUDGET_CR: 100,
  MIN_BID_INCREMENT_CR: 0.5,
  AUCTION_TIMER_SECONDS: 15,
  SQUAD_SIZE: 11,
  MAX_OVERSEAS_IN_XI: 4,
  MIN_WICKETKEEPERS: 1,
  MIN_BOWLERS_IN_ORDER: 3, // at least 3 bowling options to bowl 5 overs (max 2 overs/bowler)
  MAX_OVERS_PER_BOWLER: 2,
  TOTAL_OVERS: 5,
  BALLS_PER_OVER: 6,
  TOTAL_LEGAL_BALLS: 30,
  MAX_WICKETS: 10,
  MAX_PLAYERS_PER_ROOM: 2,
  BOUNDARY_RADIUS_M: 64,
  PITCH_LENGTH_M: 20.12,
};

export const ROLES = {
  BAT: 'BAT',
  BOWL: 'BOWL',
  AR: 'AR',
  WK: 'WK',
};

export const ROLE_LABELS = {
  BAT: 'Batsman',
  BOWL: 'Bowler',
  AR: 'All-Rounder',
  WK: 'Wicket Keeper',
};

export const SHOT_TYPES = [
  { id: 'defensive', label: 'Defensive', short: 'DEF', power: 0.35, loft: 0.08, risk: 0.04, timingWindow: 0.36, color: '#38bdf8' },
  { id: 'front_drive', label: 'Front Drive', short: 'FDR', power: 0.80, loft: 0.17, risk: 0.13, timingWindow: 0.28, color: '#10b981' },
  { id: 'back_drive', label: 'Back Drive', short: 'BDR', power: 0.76, loft: 0.20, risk: 0.15, timingWindow: 0.27, color: '#22d3ee' },
  { id: 'pull', label: 'Pull', short: 'PUL', power: 0.88, loft: 0.34, risk: 0.22, timingWindow: 0.24, color: '#f59e0b' },
  { id: 'cut', label: 'Cut', short: 'CUT', power: 0.82, loft: 0.20, risk: 0.18, timingWindow: 0.25, color: '#a855f7' },
  { id: 'sweep', label: 'Sweep', short: 'SWP', power: 0.76, loft: 0.28, risk: 0.24, timingWindow: 0.24, color: '#ec4899' },
  { id: 'lofted', label: 'Lofted', short: 'LOF', power: 1.08, loft: 0.62, risk: 0.34, timingWindow: 0.20, color: '#ef4444' },
];

export const DELIVERY_TYPES = [
  { id: 'fast', label: 'Fast', short: 'FST', speedKmh: 146, bounce: 0.76, turn: 0.02 },
  { id: 'medium', label: 'Medium Pace', short: 'MED', speedKmh: 129, bounce: 0.68, turn: 0.04 },
  { id: 'spin', label: 'Spin', short: 'SPN', speedKmh: 86, bounce: 0.56, turn: 0.34 },
  { id: 'yorker', label: 'Yorker', short: 'YRK', speedKmh: 144, bounce: 0.42, turn: 0.03 },
  { id: 'bouncer', label: 'Bouncer', short: 'BNC', speedKmh: 143, bounce: 0.96, turn: 0.02 },
  { id: 'swing', label: 'Swing', short: 'SWG', speedKmh: 136, bounce: 0.66, turn: 0.22 },
  { id: 'seam', label: 'Seam', short: 'SEM', speedKmh: 138, bounce: 0.74, turn: 0.18 },
];

export const BOWL_LINES = [
  { id: 'wide-off', label: 'Outside Off', x: 0.58 },
  { id: 'off', label: 'Off Stump', x: 0.28 },
  { id: 'middle', label: 'Middle', x: 0.0 },
  { id: 'leg', label: 'Leg Stump', x: -0.28 },
];

export const BOWL_LENGTHS = [
  { id: 'yorker', label: 'Yorker', zRatio: 0.92 },
  { id: 'full', label: 'Full', zRatio: 0.78 },
  { id: 'good', label: 'Good', zRatio: 0.60 },
  { id: 'short', label: 'Short', zRatio: 0.38 },
];

export function formatCrores(value) {
  const num = Number(value || 0);
  return `₹${num.toFixed(1)} Cr`;
}
