/** `pnpm stream` starts the server with everything a stream needs, `pnpm dev` without. */
export const STREAM = import.meta.env?.MODE === 'stream'
/** The channel given at the start: `TWITCH=name pnpm stream`. */
export const CHANNEL_AT_START: string = import.meta.env?.TWITCH ?? ''
