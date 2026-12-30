import {clearPlayback} from '../lib/cache';
import {ArtworkControls} from './LivingArt';
import {appearance,selectAppearance,type Appearance} from '../lib/appearance';
import {useEffect,useState} from 'react';
import {keepAwake,transition,type Transition,chromatic,autoNext,incognito,saved,livingArtwork,lyricMode,lyricSize} from '../lib/prefs';
import {LYRIC_MODES,type LyricMode} from '../lib/lyrics';
import {changeVolume,useVolume} from '../audio/output';
import {setPrivate} from './PrivateListening';
import {Icon} from './Icon';

function Toggle({label,value,change,disabled}:{label:string;value:boolean;change:(v:boolean)=>void;disabled?:boolean}){
  return <label className="setting-row">{label}
    <input type="checkbox" role="switch" checked={value} disabled={disabled} onChange={e=>change(e.target.checked)} />
  </label>;
}

const appearances = [
  ['system', 'System', <><rect x="2" y="4" width="20" height="14" rx="3"/><path d="M12 18v3m-4 0h8"/><path fill="currentColor" stroke="none" d="M12 4h7q3 0 3 3v8q0 3-3 3h-7Z"/></>],
  ['light', 'Light', <><circle cx="12" cy="12" r="4.4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.2 2.2m11.6 11.6L20 20M4 20l2.2-2.2M17.8 6.2 20 4"/></>],
  ['dark', 'Dark', <path d="M20.9 14.1A9.2 9.2 0 0 1 9.9 3.1a9.1 9.1 0 1 0 11 11Z"/>],
] as const

function AppearancePicker(){
  const [mode,setMode] = useState(appearance);
  function choose(value:Appearance) {
    selectAppearance(value);
    setMode(value);
  }
  return <>
    <h3>Appearance</h3>
    <div className="style-options appearance" role="group" aria-label="Appearance">
      {appearances.map(([value, label, icon]) =>
        <button key={value} aria-pressed={mode===value} onClick={()=>void choose(value)}>
          <svg aria-hidden="true" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
          {label}
        </button>)}
    </div>

  </>
}

function Playback(){
  const volume=useVolume();
  return <>
    <h3>Sound</h3>
    <label className="setting-row">Volume
      <input type="range" min="0" max="100" value={volume} onChange={e=>changeVolume(+e.target.value)}/>
      <output>{volume}%</output>
    </label>
    <Toggle label="Play next song automatically" value={autoNext.use()} change={autoNext.set}/>
    <label className="setting-row">Song transitions
      <select value={transition.use()} onChange={e=>transition.set(e.target.value as Transition)}>
        <option value="standard">2-second pause</option>
        <option value="gapless">Gapless</option>
        <option value="crossfade">Crossfade · 3 seconds</option>
      </select>
    </label>
    <h3>Display</h3>
    <Toggle label="Keep display awake in full screen" value={keepAwake.use()} change={keepAwake.set} disabled={!navigator.wakeLock}/>
    {!navigator.wakeLock && <p className="storage-note">This browser doesn’t support keeping the display awake.</p>}
    <Toggle label="Chromatic player" value={chromatic.use()} change={chromatic.set}/>
    <Toggle label="Living Artwork" value={livingArtwork.use()} change={livingArtwork.set}/>
    <ArtworkControls/>
    <h3>Lyrics</h3>
    <label className="setting-row">Lyrics mode
      <select value={lyricMode.use()} onChange={e=>lyricMode.set(e.target.value as LyricMode)}>
        {Object.entries(LYRIC_MODES).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select>
    </label>
    <label className="setting-row">Text size
      <select value={lyricSize.use()} onChange={e=>lyricSize.set(+e.target.value)}>
        {['Small','Medium','Large','Extra large'].map((name,i)=><option key={name} value={i}>{name}</option>)}
      </select>
    </label>
  </>;
}

function size(bytes:number){
  if(!bytes)return '0 MB';
  if(bytes<100000)return '< 0.1 MB';
  return bytes>=1e9?(bytes/1e9).toFixed(2)+' GB':(bytes/1e6).toFixed(1)+' MB';
}

const tabs={General:'settings',Playback:'listen',Storage:'files'} as const;
export function Settings(){
  const [tab,setTab]=useState<keyof typeof tabs>('General');
  const privacy=incognito.use();
  const count=Object.keys(saved.use()).length;
  const [clearing,setClearing]=useState(false);
  const [notice,setNotice]=useState('');
  async function clear(){
    setClearing(true);
    try{
      await clearPlayback(true);
      setUsage(await navigator.storage?.estimate?.());
      setNotice('Playback cache cleared. Your downloads are safe.');
    }catch{setNotice('Couldn’t clear the cache. Please try again.')}
    finally{setClearing(false)}
  }
  const [usage,setUsage]=useState<StorageEstimate>();
  useEffect(()=>{
    if(tab==='Storage')void navigator.storage?.estimate?.().then(setUsage).catch(()=>{});
  },[tab]);
  return <div className="vault-settings">
    <div role="group" aria-label="Settings sections" className="settings-tabs">
      {(Object.keys(tabs) as (keyof typeof tabs)[]).map(name=>
        <button key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>
          <Icon name={tabs[name]} size={16}/>{name}
        </button>)}
    </div>
    {tab==='Playback'?<Playback/>:tab==='General'?<>
    <AppearancePicker/>
    <h3>Privacy</h3>
    <Toggle label="Private listening" value={privacy} change={setPrivate}/>
    <p className="storage-note">Listen without adding plays to your history or feed.</p>
    <h3>Shortcuts</h3>
    <dl><div><dt>Find a song</dt><dd>Ctrl / ⌘ K</dd></div>
      <div><dt>Search lyrics in the player</dt><dd>Ctrl / ⌘ F</dd></div>
      <div><dt>Undo playlist edit</dt><dd>Ctrl / ⌘ Z</dd></div>
    </dl>
    </>:<>
    <h3>In this browser</h3>
    <dl><div><dt>Saved songs</dt><dd>{count}</dd></div>
      {usage?.usage!=null&&<div><dt>Site storage used</dt><dd>{size(usage.usage)}</dd></div>}
    </dl>
    <p className="storage-note">Offline songs and playback files stay in this browser. Manage individual songs in Playlists → Downloaded. Clearing site data removes them.</p>
    <button className="btn" disabled={clearing} onClick={clear}>{clearing?'Clearing…':'Clear playback cache'}</button>
    <p role="status" className="storage-note">{notice||'Temporary stems expire after two hours. The current song and offline downloads are kept.'}</p>
    </>}
  </div>;
}
