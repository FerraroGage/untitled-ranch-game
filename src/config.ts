/** The title is undecided. Change it here and nowhere else. */
export const TITLE = 'Untitled Ranch Game';
export { version as VERSION } from '../package.json';
/** Devices must share this number to play together. Raise it when messages or rules change. */
export const PROTOCOL = 10;
/** The oldest version whose unfinished runs still open. Raise it only when the map or what a run keeps really changes. */
export const OLDEST_RUN = 8;
/** People in one group. Everyone past the fourth needs a direct line, as on the same Wi-Fi: the free relay has too little to carry more. Each person has a coat color of their own, and there are eight. */
export const MOST_PLAYERS = 8, MOST_RELAYED = 4;
export const SITE_URL = 'https://ferrarogage.github.io/untitled-ranch-game/';
export const PEER_PREFIX = 'urg1-ranch-';
