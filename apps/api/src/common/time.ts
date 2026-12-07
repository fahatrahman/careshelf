export const hours = (n: number) => n * 3600_000;
export const days = (n: number) => n * 86400_000;
export const fromNow = (ms: number) => new Date(Date.now() + ms);
export const ago = (ms: number) => new Date(Date.now() - ms);
