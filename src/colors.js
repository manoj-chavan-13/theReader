export const COLORS = ['#8e3b2f', '#2f4060', '#8a6a35', '#2e6a72', '#6d4c55', '#46604a', '#3f5b88', '#7a2e3d']
export const colorOf = id => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length]
