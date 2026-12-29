/** The later designs, fetched apart from the app. Numbers are for good: new batches go on the end. */
import type { Style } from '../designs';
import { FORM } from './form';
import { PLACES } from './places';
import { SCENES } from './scenes';
import { SKY } from './sky';
import { SOUND } from './sound';
import { THINGS } from './things';
import { TOYS } from './toys';
import { WILD } from './wild';

/** One from each family in turn, so neighbours never look alike. */
const mixed = (...families: Style[][]) => Array.from({ length: families[0].length }, (_, i) => families.map((f) => f[i])).flat();

export const LATER: Style[] = [...mixed(SOUND, FORM, WILD, PLACES), ...mixed(SKY, THINGS), ...mixed(SCENES, TOYS)];
