/** The one language setting. Every Wikipedia request reads it. */
export const LANG = 'en';

/** Where the map is kept between visits. */
export const STORAGE_KEY = 'rabbit-hole:v1';

/** Sent with every Wikipedia request, as Wikimedia asks of browser clients. */
export const API_USER_AGENT = 'RabbitHole/1.0';

export const HEX = {
  ink: '#0B0B10',
  orange: '#FF5A1F',
  lime: '#C8FF2E',
  blue: '#2F5BFF',
  paper: '#F2EBDD',
} as const;
