import {AVATAR_SIZE} from './common.js';
import {draw as drawExplorer} from './1.js';
import {draw as drawWizard} from './2.js';
import {draw as drawDetective} from './3.js';
import {draw as drawChef} from './4.js';
import {draw as drawRobot} from './5.js';
import {draw as drawNinja} from './6.js';

const AVATARS = Object.freeze([
    Object.freeze({index: 1, draw: drawExplorer}),
    Object.freeze({index: 2, draw: drawWizard}),
    Object.freeze({index: 3, draw: drawDetective}),
    Object.freeze({index: 4, draw: drawChef}),
    Object.freeze({index: 5, draw: drawRobot}),
    Object.freeze({index: 6, draw: drawNinja})
]);

export {AVATAR_SIZE};
export default AVATARS;
