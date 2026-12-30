import {expect,it} from 'vitest';
import {eligible,plan} from './offline';
import type {Song} from './types';

const stems=['bass','piano','guitar','vocals','drums','other'];
const song:Song={slug:'fixture',artist:'Test',title:'Test',durationMs:8000,stems,hasVideo:true,paths:{
  stems:Object.fromEntries(stems.map(n=>[n,n+'.wav'])),mp3:'mix.mp3',video:'preview.mp4',peaks:'peaks.json',
  checkpoints:'parts.json',lyrics:'words.json',lyricsPure:'pure.json',lyricsPractice:'practice.json',lyricsLines:'lines.json'
}};
it('upgrades an offline song without changing the keys for existing files',()=>{
  const lite=plan(song,'lite'),video=plan(song,'video'),full=plan(song,'full');
  expect(lite).toHaveLength(7);
  expect(video).toHaveLength(8);
  expect(video.slice(0,7)).toEqual(lite);
  expect(full.slice(0,8)).toEqual(video);
  expect(full).toHaveLength(14);
});
it('keeps audio and video available while stems are pending',()=>{
  const partial={...song,stems:[]};
  expect(eligible(partial,'lite')).toBe(true);
  expect(eligible(partial,'video')).toBe(true);
  expect(eligible(partial,'full')).toBe(false);
  expect(eligible({...song,hasVideo:false},'video')).toBe(false);
});
