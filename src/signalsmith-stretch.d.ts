declare module 'signalsmith-stretch' {
  const create: { (ctx: BaseAudioContext): Promise<import('./audio/stretch').Stretch>; moduleUrl?: string };
  export default create;
}
