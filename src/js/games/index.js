import { TapRush } from './tap-rush.js';
import { Reaction } from './reaction.js';
import { Stack } from './stack.js';
import { Flap } from './flap.js';
import { Memory } from './memory.js';
import { Numbers } from './numbers.js';

/* placeholder leaderboards (sample names and scores) */
const board = (...a) => a.map(([n, s]) => ({ n, s }));
TapRush.board = board(['NovaFox', 41], ['PixelPete', 37], ['LunaByte', 33], ['Mochi', 29], ['Quark', 25]);
Reaction.board = board(['Turbo', 182], ['Ghosty', 196], ['NovaFox', 208], ['Zed', 219], ['Mochi', 231]);
Stack.board = board(['Quark', 34], ['LunaByte', 28], ['Zed', 23], ['PixelPete', 19], ['Ghosty', 15]);
Flap.board = board(['Mochi', 47], ['Turbo', 36], ['NovaFox', 29], ['Quark', 22], ['Zed', 17]);
Memory.board = board(['Ghosty', 18], ['PixelPete', 14], ['LunaByte', 11], ['Turbo', 9], ['Mochi', 7]);
Numbers.board = board(['Zed', 14.82], ['NovaFox', 16.35], ['Quark', 17.9], ['Turbo', 19.44], ['LunaByte', 21.1]);

export const GAMES = [TapRush, Reaction, Stack, Flap, Memory, Numbers];

