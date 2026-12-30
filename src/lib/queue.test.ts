import {expect,it} from 'vitest';
import {anchoredShuffle,setContext,addLast,getQueue,moveQueue,clearQueue,nextSlug,toggleShuffle} from './queue';
it('shuffles around the current song and maintains the remainder',()=>{
  const songs=['a','b','c','d'];
  const out=anchoredShuffle(songs,'c');
  expect(out[0]).toBe('c');
  expect(out.slice().sort()).toEqual(songs);
  setContext(songs,'a','Test');
  toggleShuffle('b');
  expect(getQueue().shuffled[0]).toBe('b');
});
it('reorders and clears the explicit queue without replacing the playlist',()=>{
  const songs=['a','b','c','d'];
  setContext(songs,'a','My list');
  addLast('b');addLast('d');addLast('c');
  moveQueue(2,0);
  expect(nextSlug(getQueue(),'a',songs,true)).toBe('c');
  clearQueue();
  expect(getQueue().upNext).toEqual([]);
  expect(getQueue().source).toBe('My list');
});

import {createPlaylist, updatePlaylist, removePlaylist, setPlaylistSlugs} from './prefs';
it('ignores cover edits, follows renames and drops deleted context without losing queued songs',()=>{
  const id=createPlaylist('Long drive','a');
  setPlaylistSlugs(id,['a','b']);
  setContext(['b','a'],'b','Long drive',id);
  addLast('later');
  const initial=getQueue();
  updatePlaylist(id,p=>({...p,cover:'art:sunset'}));
  expect(getQueue()).toBe(initial);
  updatePlaylist(id,p=>({...p,name:'Drive'}));
  expect(getQueue().source).toBe('Drive');
  expect(getQueue().context).toEqual(['b','a']);
  setPlaylistSlugs(id,['c','a']);
  expect(getQueue().context).toEqual(['c','a']);
  removePlaylist(id);
  expect(getQueue().source).toBeUndefined();
  expect(getQueue().context).toEqual([]);
  expect(getQueue().upNext).toEqual(['later']);
});

import {peek} from './queue';
it('peeks at three skips without changing the current queue',()=>{
  const q={...getQueue(),context:['a','b','c'],anchor:'a',shuffle:false,upNext:['missing','d','e']};
  expect(peek(q,'a',['a','b','c','d','e'])).toEqual(['d','e','b']);
  expect(q.upNext).toEqual(['missing','d','e']);
});
it('previews manual wraparound and shuffle order',()=>{
  const q={...getQueue(),shuffled:['c','b','a'],shuffle:true,upNext:[]};
  expect(peek(q,'b',['a','b','c'])).toEqual(['a','c','b']);
});

import {arrived,peekEntries,preparePeekSelection} from './queue';
it('selects only the chosen queued occurrence, preserving earlier entries and duplicates',()=>{
  clearQueue();setContext(['a','b','c'],'a');if(getQueue().shuffle)toggleShuffle('a');
  addLast('missing');addLast('b');addLast('d');addLast('b');addLast('e');
  const all=['a','b','c','d','e'],q=getQueue();
  expect(peekEntries(q,'a',all)).toEqual([{slug:'b',queueIndex:1},{slug:'d',queueIndex:2},{slug:'b',queueIndex:3}]);
  const selected=preparePeekSelection('a',all,2,{slug:'b',queueIndex:3},q);
  expect(selected).not.toBeNull();arrived('b',selected!);
  expect(getQueue().upNext).toEqual(['missing','b','d','e']);
  expect(getQueue().anchor).toBe('a');
});
it('preserves the explicit queue when selecting a preview position from context',()=>{
  clearQueue();setContext(['a','b','c'],'a');if(getQueue().shuffle)toggleShuffle('a');addLast('b');
  const all=['a','b','c'],q=getQueue();
  const preview=peekEntries(q,'a',all);expect(preview).toEqual([{slug:'b',queueIndex:0},{slug:'c',queueIndex:null},{slug:'a',queueIndex:null}]);
  const selected=preparePeekSelection('a',all,1,preview[1],q);expect(selected).not.toBeNull();
  arrived('c',selected!);expect(getQueue().upNext).toEqual(['b']);expect(getQueue().anchor).toBe('c');
});
it('rejects a stale popup and never consumes an unrelated occurrence after reordering',()=>{
  clearQueue();setContext(['a','b','c'],'a');addLast('b');addLast('c');
  const all=['a','b','c'],q=getQueue(),entry=peekEntries(q,'a',all)[1];
  const selected=preparePeekSelection('a',all,1,entry,q);expect(selected).not.toBeNull();moveQueue(1,0);
  expect(preparePeekSelection('a',all,1,entry,q)).toBeNull();
  arrived('c',selected!);expect(getQueue().upNext).toEqual(['c','b']);
});
it('keeps standard Next arrival behavior',()=>{
  clearQueue();setContext(['a','b','c'],'a');addLast('b');addLast('b');
  expect(nextSlug(getQueue(),'a',['a','b','c'],true)).toBe('b');arrived('b');expect(getQueue().upNext).toEqual(['b']);
  arrived('b');expect(getQueue().upNext).toEqual([]);arrived('c');expect(getQueue().anchor).toBe('c');
});
