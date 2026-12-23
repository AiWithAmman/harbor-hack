/** The wave that turns the line drawing into the real harbor: how far from the camera it has come, in metres. */
export const REVEAL = 2900; // milliseconds
export const reachAt = (share: number) => 45 * Math.exp(share * 5.1);
export const INK = [7, 24, 43]; // the dark blue behind the lines
