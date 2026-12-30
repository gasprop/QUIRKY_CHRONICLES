import {it,expect} from 'vitest';
import {timing} from './transition';

it('aligns the start of a gapless song with the current audio boundary',()=>{
  const result=timing('gapless',.218,90);
  expect(result).toEqual({delay:.218,fade:0});
});
it('crossfades the final three seconds and shortens a late transition',()=>{
  expect(timing('crossfade',3.25,60)).toEqual({delay:.25,fade:3});
  expect(timing('crossfade',.3,60)).toEqual({delay:0,fade:.3});
  expect(timing('crossfade',3,2)).toEqual({delay:2,fade:1});
});
