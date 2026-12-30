/** Direct, public Hugging Face base URL. No token, no proxy: the browser streams from here. */
declare const __PUBLIC_MUSIC_BASE__: string;
export const BASE_URL = __PUBLIC_MUSIC_BASE__;

export const USE_MOCK = import.meta.env.VITE_USE_MOCK === '1';

/** Center hero image. Replace public/character.webp, or set VITE_CHARACTER_IMAGE. */
export const CHARACTER_IMAGE: string = import.meta.env.VITE_CHARACTER_IMAGE || '/character.webp';
