export const local = (s: number) =>
  s
    ? new Date((s - new Date(s * 1000).getTimezoneOffset() * 60) * 1000)
        .toISOString()
        .slice(0, 16)
    : "";
export const seconds = (v: string) => (v ? new Date(v).getTime() / 1000 : 0);
