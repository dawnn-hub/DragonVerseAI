/**
 * Simplex Noise Engine for Natural Terrain Generation
 * 
 * This module provides a pure TypeScript implementation of Simplex noise
 * (Ken Perlin's improved noise algorithm) optimized for hex-based map generation.
 * 
 * Key features:
 * - Seedable random number generation for reproducible terrain
 * - 2D Simplex noise with values between -1 and 1
 * - Fractal/octave noise for more natural terrain patterns
 * - Terrain layer generators for elevation, moisture, and temperature
 */

/**
 * Gradient vectors for 2D Simplex noise.
 * These 12 vectors point to the vertices of a regular icosahedron.
 */
const GRAD_2D: [number, number][] = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [-1, 1], [1, -1], [-1, -1]
];

/**
 * Skewing factors for 2D Simplex noise.
 * F2 skews the input space to determine which simplex cell we're in.
 * G2 unskews the cell origin back to (x, y) space.
 */
const F2 = 0.5 * (Math.sqrt(3) - 1); // ~0.366
const G2 = (3 - Math.sqrt(3)) / 6;   // ~0.211

/**
 * SimplexNoise - Pure TypeScript implementation of 2D Simplex noise
 * 
 * Simplex noise produces smooth, natural-looking randomness that's ideal
 * for terrain generation. Unlike Perlin noise, it has no directional artifacts
 * and is computationally efficient.
 */
export class SimplexNoise {
  private perm: Uint8Array;
  private permMod12: Uint8Array;

  /**
   * Creates a new SimplexNoise generator.
   * 
   * @param seed - Optional seed for reproducible noise. If not provided,
   *               uses current timestamp for randomization.
   */
  constructor(seed?: number) {
    this.perm = new Uint8Array(512);
    this.permMod12 = new Uint8Array(512);
    this.initPermutationTable(seed ?? Date.now());
  }

  /**
   * Initializes the permutation table using a seeded random number generator.
   * The permutation table is used to hash coordinates to gradient indices.
   * 
   * @param seed - Seed value for the random number generator
   */
  private initPermutationTable(seed: number): void {
    // Create initial ordered array [0, 1, 2, ..., 255]
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      p[i] = i;
    }

    // Shuffle using Fisher-Yates algorithm with seeded RNG
    let s = seed;
    for (let i = 255; i > 0; i--) {
      // Simple seeded random using linear congruential generator
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      // Swap elements
      [p[i], p[j]] = [p[j], p[i]];
    }

    // Duplicate the permutation table to avoid overflow checks
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
      this.permMod12[i] = this.perm[i] % 12;
    }
  }

  /**
   * Computes 2D Simplex noise at the given coordinates.
   * 
   * @param x - X coordinate in noise space
   * @param y - Y coordinate in noise space
   * @returns Noise value between -1 and 1
   * 
   * The algorithm works by:
   * 1. Skewing input coordinates to find the simplex cell
   * 2. Determining which triangle within the cell contains the point
   * 3. Computing contributions from each corner of the triangle
   * 4. Summing the contributions for the final noise value
   */
  noise2D(x: number, y: number): number {
    // Skew the input space to determine which simplex cell we're in
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);

    // Unskew the cell origin back to (x, y) space
    const t = (i + j) * G2;
    const X0 = i - t; // Cell origin in (x, y) space
    const Y0 = j - t;
    const x0 = x - X0; // Distances from cell origin
    const y0 = y - Y0;

    // Determine which simplex (triangle) we're in
    // For 2D, the simplex is a triangle. We need to determine which
    // of the two triangles in the rhombus-shaped cell contains our point.
    let i1: number, j1: number;
    if (x0 > y0) {
      // Lower triangle, XY order: (0,0)->(1,0)->(1,1)
      i1 = 1;
      j1 = 0;
    } else {
      // Upper triangle, YX order: (0,0)->(0,1)->(1,1)
      i1 = 0;
      j1 = 1;
    }

    // Offsets for middle corner in (x, y) space
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;

    // Offsets for last corner in (x, y) space
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;

    // Hash coordinates to get gradient indices
    const ii = i & 255;
    const jj = j & 255;
    const gi0 = this.permMod12[ii + this.perm[jj]];
    const gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]];
    const gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]];

    // Calculate contributions from the three corners
    let n0 = 0, n1 = 0, n2 = 0;

    // Corner 0 contribution
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      t0 *= t0;
      n0 = t0 * t0 * this.dot2D(gi0, x0, y0);
    }

    // Corner 1 contribution
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      t1 *= t1;
      n1 = t1 * t1 * this.dot2D(gi1, x1, y1);
    }

    // Corner 2 contribution
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      t2 *= t2;
      n2 = t2 * t2 * this.dot2D(gi2, x2, y2);
    }

    // Scale the result to approximately [-1, 1]
    // The factor 70 is empirically determined to fit the range
    return 70 * (n0 + n1 + n2);
  }

  /**
   * Computes dot product of gradient vector and distance vector.
   * 
   * @param gi - Gradient index (0-11)
   * @param x - X component of distance vector
   * @param y - Y component of distance vector
   */
  private dot2D(gi: number, x: number, y: number): number {
    const g = GRAD_2D[gi];
    return g[0] * x + g[1] * y;
  }

  /**
   * Generates fractal (octave) noise by layering multiple noise samples.
   * 
   * This creates more natural-looking terrain by combining noise at different
   * frequencies and amplitudes. Each octave adds finer detail.
   * 
   * @param x - X coordinate in noise space
   * @param y - Y coordinate in noise space
   * @param octaves - Number of noise layers to combine (typically 4-8)
   * @param persistence - Amplitude multiplier per octave (typically 0.5)
   *                      Lower values = smoother terrain
   * @param lacunarity - Frequency multiplier per octave (typically 2.0)
   *                     Higher values = more detail variation between octaves
   * @returns Noise value between -1 and 1
   * 
   * Example usage for terrain:
   * - Mountains: octaves=6, persistence=0.5, lacunarity=2.0
   * - Rolling hills: octaves=4, persistence=0.4, lacunarity=2.0
   * - Gentle plains: octaves=3, persistence=0.3, lacunarity=2.0
   */
  fractalNoise2D(
    x: number,
    y: number,
    octaves: number,
    persistence: number,
    lacunarity: number
  ): number {
    let total = 0;
    let frequency = 1;
    let amplitude = 1;
    let maxValue = 0; // Used for normalizing result

    for (let i = 0; i < octaves; i++) {
      total += this.noise2D(x * frequency, y * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    // Normalize to [-1, 1] range
    return total / maxValue;
  }
}

/**
 * Converts axial hex coordinates (q, r) to Cartesian coordinates (x, y)
 * suitable for noise sampling.
 * 
 * Hex grids use axial coordinates where:
 * - q increases to the right
 * - r increases diagonally down-right
 * 
 * This function converts to Cartesian space while preserving
 * the natural spacing of hexagonal cells.
 * 
 * @param q - Axial q coordinate (column)
 * @param r - Axial r coordinate (row)
 * @returns Cartesian coordinates {x, y}
 */
export function hexToNoiseCoords(q: number, r: number): { x: number; y: number } {
  // Convert axial to Cartesian using standard hex grid spacing
  // The hex width is 3/2 units, height is sqrt(3) units
  const x = q * 1.5;
  const y = r * Math.sqrt(3) + q * (Math.sqrt(3) / 2);
  return { x, y };
}

/**
 * Creates a unique string key for hex coordinates.
 * Used as Map keys for terrain layer storage.
 * 
 * @param q - Axial q coordinate
 * @param r - Axial r coordinate
 */
function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

/**
 * Generates an elevation layer for a set of hex coordinates.
 * 
 * Elevation is the foundation of terrain generation, affecting:
 * - Biome distribution (mountains vs valleys)
 * - Water placement (oceans, lakes, rivers)
 * - Temperature (higher elevation = colder)
 * 
 * @param hexes - Array of hex coordinates {q, r}
 * @param scale - Noise scale (0.05-0.15 recommended for hex maps)
 *                Smaller = larger terrain features
 * @param seed - Random seed for reproducibility
 * @returns Map of hex keys to elevation values (0-1)
 * 
 * The function uses fractal noise with:
 * - 6 octaves for detailed terrain variation
 * - 0.5 persistence for balanced smoothness
 * - 2.0 lacunarity for natural frequency progression
 */
export function generateElevationLayer(
  hexes: Array<{ q: number; r: number }>,
  scale: number,
  seed: number
): Map<string, number> {
  const noise = new SimplexNoise(seed);
  const elevationMap = new Map<string, number>();

  for (const hex of hexes) {
    const { x, y } = hexToNoiseCoords(hex.q, hex.r);
    
    // Generate base elevation using fractal noise
    // 6 octaves provides good detail without being too noisy
    const rawNoise = noise.fractalNoise2D(
      x * scale,
      y * scale,
      6,    // octaves
      0.5,  // persistence
      2.0   // lacunarity
    );
    
    // Normalize from [-1, 1] to [0, 1]
    const elevation = (rawNoise + 1) / 2;
    
    elevationMap.set(hexKey(hex.q, hex.r), elevation);
  }

  return elevationMap;
}

/**
 * Generates a moisture layer for a set of hex coordinates.
 * 
 * Moisture affects vegetation and biome type:
 * - Low moisture: deserts, savannas
 * - Medium moisture: grasslands, forests
 * - High moisture: swamps, rainforests
 * 
 * Uses a different seed offset to ensure moisture patterns
 * don't correlate directly with elevation.
 * 
 * @param hexes - Array of hex coordinates {q, r}
 * @param scale - Noise scale (0.05-0.15 recommended)
 * @param seed - Random seed for reproducibility
 * @returns Map of hex keys to moisture values (0-1)
 */
export function generateMoistureLayer(
  hexes: Array<{ q: number; r: number }>,
  scale: number,
  seed: number
): Map<string, number> {
  // Offset seed to decorrelate from elevation
  const noise = new SimplexNoise(seed + 31337);
  const moistureMap = new Map<string, number>();

  for (const hex of hexes) {
    const { x, y } = hexToNoiseCoords(hex.q, hex.r);
    
    // Use slightly different parameters for moisture
    // Fewer octaves for smoother, larger moisture regions
    const rawNoise = noise.fractalNoise2D(
      x * scale * 0.8, // Slightly larger features than elevation
      y * scale * 0.8,
      4,    // octaves - smoother than elevation
      0.6,  // persistence - slightly more contrast
      2.0   // lacunarity
    );
    
    // Normalize from [-1, 1] to [0, 1]
    const moisture = (rawNoise + 1) / 2;
    
    moistureMap.set(hexKey(hex.q, hex.r), moisture);
  }

  return moistureMap;
}

/**
 * Generates a temperature layer for a set of hex coordinates.
 * 
 * Temperature is influenced by:
 * 1. Base noise pattern (climate zones)
 * 2. Elevation (higher = colder, lapse rate ~6°C per 1000m)
 * 
 * This creates realistic temperature gradients where mountains
 * are colder than surrounding lowlands.
 * 
 * @param hexes - Array of hex coordinates {q, r}
 * @param scale - Noise scale (0.05-0.15 recommended)
 * @param seed - Random seed for reproducibility
 * @param elevationLayer - Pre-generated elevation data to modify temperature
 * @returns Map of hex keys to temperature values (0-1)
 *          0 = very cold (arctic), 1 = very hot (desert)
 */
export function generateTemperatureLayer(
  hexes: Array<{ q: number; r: number }>,
  scale: number,
  seed: number,
  elevationLayer: Map<string, number>
): Map<string, number> {
  // Different seed offset for temperature patterns
  const noise = new SimplexNoise(seed + 77777);
  const temperatureMap = new Map<string, number>();

  // Elevation impact on temperature
  // Each 0.1 elevation (10% of max height) reduces temp by 0.06
  // This simulates ~6°C cooling per 1000m of altitude
  const elevationTemperatureFactor = 0.6;

  for (const hex of hexes) {
    const { x, y } = hexToNoiseCoords(hex.q, hex.r);
    
    // Base temperature from noise (climate zones)
    // Larger scale = larger climate regions
    const rawNoise = noise.fractalNoise2D(
      x * scale * 0.5, // Larger features for climate zones
      y * scale * 0.5,
      3,    // octaves - smooth climate transitions
      0.4,  // persistence - gentle variation
      2.0   // lacunarity
    );
    
    // Normalize to [0, 1]
    let temperature = (rawNoise + 1) / 2;
    
    // Apply elevation cooling effect
    const elevation = elevationLayer.get(hexKey(hex.q, hex.r)) ?? 0.5;
    
    // Higher elevation = lower temperature
    // Subtract based on how high above "sea level" (0.3) the hex is
    const elevationAboveSeaLevel = Math.max(0, elevation - 0.3);
    temperature -= elevationAboveSeaLevel * elevationTemperatureFactor;
    
    // Clamp to valid range
    temperature = Math.max(0, Math.min(1, temperature));
    
    temperatureMap.set(hexKey(hex.q, hex.r), temperature);
  }

  return temperatureMap;
}
