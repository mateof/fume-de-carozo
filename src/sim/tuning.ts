export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const COUNTDOWN_SECONDS = 3;
export const GRAVITY = 28;

export const ENGINE = {
  topSpeed: 48,
  acceleration: 34,
  coastDrag: 7,
  overspeedDrag: 1.6,
  brake: 52,
  reverseAcceleration: 20,
  reverseTopSpeed: 14,
  vergeTopSpeed: 25,
  vergeDrag: 2.4,
};

export const STEERING = {
  response: 11,
  release: 16,
  yawResponse: 15,
  yawAtLowSpeed: 2.7,
  yawAtTopSpeed: 0.76,
  fullYawSpeed: 8,
  cornerScrub: 7,
  airYaw: 0.9,
  roadAlign: 1.5,
  roadAlignReach: 0.6,
  roadAlignMinSpeed: 10,
  forkFreedom: 24,
};

export const GRIP = {
  road: 9,
  verge: 5,
  oil: 0.35,
  recovery: 6.5,
};

export const DRIFT = {
  minSpeed: 17,
  exitSpeed: 12,
  minSteer: 0.25,
  baseAngle: 0.4,
  steerAngle: 0.22,
  angleResponse: 6.5,
  baseTurn: 0.92,
  steerTurn: 0.68,
  referenceSpeed: 45,
  maxTurnScale: 1.4,
  topSpeedFactor: 0.97,
  firstCharge: 0.5,
  secondCharge: 1.05,
  recoveryTime: 0.35,
  breakingImpact: 9,
};

export const BOOST = {
  firstTime: 0.45,
  secondTime: 0.95,
  topSpeedFactor: 1.17,
  acceleration: 34,
};

export const TURBO = {
  startAmount: 0.55,
  minToStart: 0.12,
  drain: 0.42,
  recharge: 0.045,
  driftRecharge: 0.17,
  cleanLanding: 0.08,
  topSpeedFactor: 1.32,
  acceleration: 38,
};

export const OIL = {
  duration: 0.85,
  immunity: 0.7,
  steerFactor: 0.35,
  wobble: 1.5,
};

export const PUDDLE = {
  turn: 0.8,
  drag: 0.6,
};

export const PATCHES = {
  dirt: { topSpeed: 0.88, turn: 0.92, brake: 0.75, traction: 0.85, grip: 0.45, hold: 'offroad' },
  sand: { topSpeed: 0.8, turn: 0.9, brake: 0.95, traction: 0.6, grip: 0.7, hold: 'offroad' },
  ice: { topSpeed: 1, turn: 0.62, brake: 0.35, traction: 0.5, grip: 0.3, hold: 'snowHold' },
  wood: { topSpeed: 1, turn: 0.95, brake: 0.9, traction: 0.95, grip: 0.8, hold: null },
  wash: { topSpeed: 0.97, turn: 0.8, brake: 0.75, traction: 0.9, grip: 0.5, hold: 'wetHold' },
} as const;

export const SWELL = {
  notice: 1.6,
};

export const WIND = {
  interval: 6,
  shortest: 1.8,
  longest: 3.4,
  rise: 0.6,
  weakest: 0.7,
  veer: 1.2,
  airShare: 0.12,
};

export const CAR = {
  halfLength: 2.1,
  halfWidth: 1,
  circleRadius: 1.12,
  circleOffset: 1.05,
  height: 1.2,
};

export const IMPACT = {
  wallBounce: 0.32,
  wallFriction: 0.985,
  wallAlign: 5,
  carBounce: 0.45,
  obstacleBounce: 0.45,
  crateSpeedKept: 0.9,
  crateReturn: 9,
};

export const AIR = {
  liftoffGap: 0.07,
  maxLaunchSpeed: 13,
  ledgeForgiveness: 0.9,
  climbableStep: 0.4,
};

export const RESCUE = {
  sinkTime: 0.85,
  sinkSpeed: 1.6,
  holdTime: 0.55,
  launchSpeed: 14,
  ghostTime: 2,
  stuckSpeed: 2.5,
  stuckTime: 2.6,
  gateMargin: 6,
};

export const WRONG_WAY_DELAY = 0.7;
export const WATER_DEPTH = -2.4;
export const WATER_SURFACE = -0.4;
