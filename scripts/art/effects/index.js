import {draw as drawExplosion} from './explosion.js';
import {draw as drawDefuse} from './defuse.js';
import {draw as drawNope} from './nope.js';
import {draw as drawShuffle} from './shuffle.js';
import {draw as drawDraw} from './draw.js';

const EFFECTS = Object.freeze({
    explosion: Object.freeze({frames: 12, duration: 900, draw: drawExplosion}),
    defuse: Object.freeze({frames: 10, duration: 750, draw: drawDefuse}),
    nope: Object.freeze({frames: 8, duration: 600, draw: drawNope}),
    shuffle: Object.freeze({frames: 10, duration: 750, draw: drawShuffle}),
    draw: Object.freeze({frames: 8, duration: 600, draw: drawDraw})
});

export default EFFECTS;
