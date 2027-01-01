// Brush counts, paint colours and local WebGL textures. Text and links live in index.html.
window.SITE = {
  get brushes() { return this.mobile.matches ? 2 : 3; },
  mobile: matchMedia('(max-width: 820px), (pointer: coarse)'),
  get pixelRatio() { return Math.min(devicePixelRatio || 1, this.mobile.matches ? 1.5 : 2); },
};

/* Tubes of paint. Each letter or stroke is loaded with three of these. */
window.PAINT = {
  canvas: '#F1F2F0', blue: '#1C2FD0', blueLight: '#3E63FF', blueDeep: '#101A86',
  yellow: '#FFC20E', yellowLight: '#FFDE45', orange: '#FF8A12',
  red: '#E5391B', redLight: '#FF6A3C', redDeep: '#A81C10',
  green: '#0B7F5C', rose: '#D22B66', violet: '#6432C4',
  white: '#FBFBF7', graphite: '#3A3A42',
};

window.PICTURES = {
  yash: { paint: 'media/yash.webp' },
  front: { pencil: 'media/front-sketch.webp' },
};
