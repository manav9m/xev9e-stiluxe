/* Everything you are likely to change per car lives here. Colours are matched by eye to the brochure. */
export const PAINTS = [
  { name: 'Blu Velluto', finish: 'Satin', base: '#123a63', flop: '#0d5254', chip: '#1c4d80', metal: .72, rough: .40, coat: .42, coatRough: .36 },
  { name: 'Graphite Storm', finish: 'Satin', base: '#5b646b', flop: '#3d464f', chip: '#77828a', metal: .75, rough: .42, coat: .40, coatRough: .38 },
  { name: 'Oceanic Blue', finish: 'Gloss', base: '#0a2747', flop: '#07343f', chip: '#12406f', metal: .66, rough: .36, coat: 1, coatRough: .025 },
  { name: 'Ruby Velvet', finish: 'Gloss', base: '#4c0818', flop: '#25030c', chip: '#6b0f22', metal: .66, rough: .36, coat: 1, coatRough: .025 },
  { name: 'Tango Red', finish: 'Gloss', base: '#c30a1c', flop: '#7c0410', chip: '#e01528', metal: .45, rough: .38, coat: 1, coatRough: .025 },
  { name: 'Desert Myst', finish: 'Gloss', base: '#bda584', flop: '#8f7c60', chip: '#d8c6ab', metal: .72, rough: .36, coat: 1, coatRough: .03 },
  { name: 'Everest White', finish: 'Gloss', base: '#e6e4df', flop: '#c9cbcc', chip: '#ffffff', metal: .08, rough: .44, coat: 1, coatRough: .025 },
  { name: 'Stealth Black', finish: 'Gloss', base: '#0d0c0c', flop: '#070707', chip: '#2a2725', metal: .55, rough: .34, coat: 1, coatRough: .02 },
  { name: 'Deep Forest', finish: 'Gloss', base: '#46553a', flop: '#2a3a2c', chip: '#66775a', metal: .70, rough: .38, coat: 1, coatRough: .03 }
];
export const SCENES = {
  hall: { mode: 0, exposure: 1.16, env: 1.08, refl: 1, bloom: .30, shadowTint: [.94, 1.0, 1.10], lightTint: [1.04, 1.0, .95], contrast: 1.10, vignette: .60, saturation: .98 },
  // photo: file prefix. sunAt: bearing in the photograph and height above the horizon, in degrees
  day: { photo: 'day', mode: 1, exposure: 1.22, env: 1.2, refl: 0, bloom: .10, bg: 1.0, bgMax: 9, sunAt: [216, 20.4], clampSun: 40, sun: 3.2, sunColor: '#ffe9cf', shade: [.40, .46, .58], shadowTint: [.96, 1.0, 1.05], lightTint: [1.02, 1.0, .97], contrast: 1.08, vignette: .20, saturation: 1.12, lamps: 1 },
  dusk: { photo: 'dusk', high: 'dawn_high.webp', mode: 2, exposure: 1.18, env: 1.7, refl: .8, bloom: .22, bg: 1.0, bgMax: 14, sunAt: [57.1, 3.6], clampSun: 26, sun: 3.4, sunColor: '#ffa860', shade: [.50, .54, .68], shadowTint: [.94, 1.0, 1.08], lightTint: [1.05, 1.0, .93], contrast: 1.10, vignette: .40, saturation: 1.06, lamps: 1 },
  night: { photo: 'night', mode: 3, exposure: 1.9, env: 6.0, refl: 1, bloom: .17, bg: 1.0, bgMax: 12, sunAt: [0, 40], clampSun: 40, sun: 1.3, sunColor: '#a9c4ff', sunDir: [-.5, .75, .55], shade: [.45, .5, .6], shadowTint: [.94, 1.0, 1.10], lightTint: [1.04, 1.0, .95], contrast: 1.08, vignette: .42, saturation: 1.04, lamps: 2 }
};
/* How far the photographed place is turned round the car, as a fraction of a full circle. This puts the towers behind the car in the opening view. */
export const TURN = .2442;
/* Notes come from the brochure. */
export const SHOTS = {
  front: { label: 'Front', pos: [-5.2, .95, .9], at: [.2, .72, 0], note: 'Blade-shaped daytime running lights. The centre light bar comes from variant Three.' },
  wheel: { label: 'Wheel', pos: [-1.9, .62, 3.1], at: [.15, .52, .8], note: '19-inch wheels. Alloys from variant Two; variant One has steel wheels with aero covers.' },
  side: { label: 'Side', pos: [1.5, .95, 7.0], at: [1.5, .78, 0], note: '4,789 mm long on a 2,775 mm wheelbase, with 207 mm unladen ground clearance.' },
  rear: { label: 'Rear', pos: [7.4, 1.15, 3.7], at: [2.5, .85, 0], note: '663-litre boot, plus a 150-litre front trunk.' },
  roof: { label: 'Roof', pos: [-2.6, 4.3, 3.6], at: [1.6, .8, 0], note: 'Fixed glass Infinity Roof as standard; the galaxy pattern comes on variant Four.' }
};
