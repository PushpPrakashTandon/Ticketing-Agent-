// Draws Bob as SVG from his look settings. Used by the desktop figure, the settings preview and the icon.
(function () {
  const INK = '#2a2130';
  const OPTIONS = {
    hair: { swoop: 'Swoop', short: 'Short', side: 'Side part', buzz: 'Buzz cut', curly: 'Curly', afro: 'Afro', spiky: 'Spiky', mohawk: 'Mohawk', long: 'Long', ponytail: 'Ponytail', braids: 'Braids', bun: 'Bun', bald: 'Bald' },
    eyes: { round: 'Round', sparkle: 'Sparkly', lashes: 'Lashes', dot: 'Dots', sleepy: 'Sleepy', wink: 'Wink' },
    brows: { natural: 'Natural', thick: 'Thick', thin: 'Thin', cheeky: 'One raised', none: 'None' },
    nose: { small: 'Small', button: 'Button', wide: 'Wide', pointy: 'Pointy', none: 'None' },
    mouth: { smile: 'Smile', grin: 'Big grin', smirk: 'Smirk', cat: 'Cat smile', calm: 'Calm' },
    facialHair: { none: 'None', stubble: 'Stubble', moustache: 'Moustache', handlebar: 'Handlebar', goatee: 'Goatee', beard: 'Beard', longbeard: 'Long beard' },
    cheeks: { none: 'None', soft: 'Soft', rosy: 'Rosy' },
    marks: { none: 'None', freckles: 'Freckles', spot: 'Beauty spot', scar: 'Scar', bindi: 'Bindi', plaster: 'Plaster' },
    earrings: { none: 'None', studs: 'Studs', hoops: 'Hoops' },
    outfit: { hoodie: 'Hoodie', tee: 'T-shirt', shirt: 'Shirt and tie', kurta: 'Kurta', jacket: 'Jacket', suit: 'Suit', labcoat: 'Lab coat', jersey: 'Sports jersey', dungarees: 'Dungarees' },
    pattern: { plain: 'Plain', stripes: 'Stripes', dots: 'Dots', checks: 'Checks' },
    bottoms: { trousers: 'Trousers', shorts: 'Shorts', skirt: 'Skirt' },
    shoeStyle: { sneakers: 'Trainers', boots: 'Boots' },
    hat: { none: 'None', cap: 'Cap', beanie: 'Beanie', turban: 'Turban', grad: 'Graduation cap', cowboy: 'Cowboy hat', wizard: 'Wizard hat', crown: 'Crown', santa: 'Santa hat', party: 'Party hat', headband: 'Headband', flower: 'Flower' },
    glasses: { none: 'None', round: 'Round', square: 'Square', shades: 'Sunglasses', hearts: 'Hearts', monocle: 'Monocle' },
    extra: { none: 'None', scarf: 'Scarf', headphones: 'Headphones', medal: 'Medal', bowtie: 'Bow tie', beads: 'Beads', cape: 'Cape', backpack: 'Backpack' },
    base: { block: 'Classic block', disc: 'Round disc', books: 'Stack of books', grass: 'Grass', cloud: 'Cloud', none: 'None' },
    pet: { none: 'Nobody', cat: 'Cat', dog: 'Dog', duck: 'Duck', cactus: 'Cactus', robot: 'Tiny robot' },
  };
  const TOPS = ['#e4572e', '#f2b134', '#2f8f6b', '#2f6fd1', '#7a4fc0', '#e88bab', '#f4f0e6', '#3a3a44'];
  const COLORS = {
    skin: ['#f6d3b6', '#e5b088', '#c98f62', '#a56a41', '#7c4a2c', '#53301d'],
    hairColor: ['#2b1d17', '#5b3521', '#a8672f', '#e2b65b', '#b8b4b0', '#3f6fd1', '#d8508c'],
    eyeColor: ['#5a3a22', '#2f6b4f', '#2f6fae', '#2a2130', '#7a4fc0'],
    topColor: TOPS, hatColor: TOPS, accent: ['#d8323c', '#f2b134', '#2f8f6b', '#2f6fd1', '#7a4fc0', '#e88bab', '#33303f', '#fff8ea'],
    trousers: ['#34507a', '#3a3a44', '#8a6a45', '#5d7050', '#d9cfb8', '#a8323c'],
    shoes: ['#fff8ea', '#33303f', '#d8323c', '#2f6fd1', '#8a5a34'],
    baseColor: ['#5a3b2a', '#33303f', '#e9e4da', '#2f8f6b', '#2f6fd1', '#a8323c', '#7a4fc0'],
  };
  const shade = (hex, k) => '#' + [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0');
  }).join('');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const P = (d, fill, sw = 3) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const line = (d, c = INK, w = 3) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // Overlapping circles drawn as one outlined shape.
  const puff = (pts, fill) => pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 1.5}" fill="${INK}"/>`).join('') + pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r - 1.5}" fill="${fill}"/>`).join('');

  function hairFor(L) {
    const c = L.hairColor, hatOn = !['none', 'headband', 'flower'].includes(L.hat);
    let kind = L.hair; if (hatOn && ['swoop', 'spiky', 'mohawk', 'side'].includes(kind)) kind = 'short';
    const short = P('M46 100 C40 50 74 32 110 32 C146 32 180 50 174 100 C170 82 162 72 152 66 C126 76 90 74 68 66 C58 72 50 84 46 100Z', c);
    const nape = (y) => P(`M45 100 C40 48 74 32 110 32 C146 32 180 48 175 100 C176 ${y - 22} 160 ${y} 110 ${y} C60 ${y} 44 ${y - 22} 45 100Z`, c);
    const curls = [[54, 82, 15], [62, 60, 17], [82, 44, 18], [108, 38, 19], [134, 43, 18], [156, 58, 17], [166, 82, 15], [94, 58, 14], [124, 58, 14]];
    const longShape = P('M42 96 C36 40 74 28 110 28 C146 28 184 40 178 96 L184 158 C166 172 54 172 36 158Z', c);
    const ring = (r, n, k) => Array.from({ length: n }, (_, i) => [110 + Math.cos((i / n) * 6.283) * (r - k + 8), 80 + Math.sin((i / n) * 6.283) * (r - k + 8), k]);
    const plaits = [46, 174].map((x) => puff([[x, 130, 10], [x, 145, 9.5], [x, 159, 8.5], [x, 176, 6]], c) + `<rect x="${x - 6}" y="165" width="12" height="6" rx="2" fill="${L.accent}" stroke="${INK}" stroke-width="2"/>`).join('');
    const bun = hatOn ? '' : P('M88 30 C84 6 136 6 132 30 C130 42 90 42 88 30Z', c);
    if (L.hat === 'turban') return { back: '', front: '', rear: '' };
    return ({
      bald: { back: '', front: '', rear: '' },
      short: { back: '', front: short, rear: nape(140) },
      swoop: { back: '', front: P('M46 102 C32 46 70 18 124 20 C162 20 184 54 174 102 C171 82 165 72 156 66 C130 72 94 68 76 52 C72 72 54 80 46 102Z', c) + line('M84 40 C104 52 130 54 150 50', shade(c, .25), 2.5), rear: nape(142) },
      curly: { back: '', front: puff(curls, c), rear: nape(134) + puff([...curls, [70, 90, 18], [100, 88, 20], [134, 90, 20], [70, 118, 17], [100, 122, 19], [134, 120, 18], [154, 104, 15]], c) + `<ellipse cx="108" cy="90" rx="52" ry="36" fill="${c}"/>` },
      spiky: { back: '', front: short + P('M46 100 L34 66 L58 68 L52 34 L82 48 L94 14 L114 42 L138 14 L144 48 L172 36 L164 68 L186 70 L174 100 C170 84 164 78 154 72 L138 82 L122 70 L106 84 L90 70 L72 82 C58 76 50 86 46 100Z', c), rear: nape(140) + P('M46 100 L34 66 L58 68 L52 34 L82 48 L94 14 L114 42 L138 14 L144 48 L172 36 L164 68 L186 70 L174 100 C176 124 150 142 110 142 C70 142 44 124 46 100Z', c) },
      long: { back: longShape, front: P('M46 104 C38 48 74 30 110 30 C146 30 182 48 174 104 C168 84 150 74 124 48 C104 72 58 78 46 104Z', c), rear: longShape },
      side: { back: '', front: P('M46 102 C40 48 72 28 110 28 C148 28 182 48 174 102 C170 86 164 78 158 74 C124 82 90 74 70 44 C68 66 56 82 46 102Z', c), rear: nape(142) },
      buzz: { back: '', front: P('M48 92 C46 54 76 36 110 36 C144 36 174 54 172 92 C168 76 160 68 150 64 C126 72 94 72 70 64 C60 68 52 76 48 92Z', c + 'b0', 2), rear: P('M48 98 C44 54 76 36 110 36 C144 36 176 54 172 98 C170 122 150 134 110 134 C70 134 50 122 48 98Z', c + 'b0', 2) },
      afro: { back: puff(ring(76, 12, 20), c) + `<circle cx="110" cy="80" r="76" fill="${c}"/>`, front: short, rear: puff(ring(70, 12, 22), c) + `<circle cx="110" cy="80" r="74" fill="${c}"/>` },
      mohawk: { back: '', front: P('M92 68 C88 40 88 14 92 -4 L102 8 L110 -12 L118 8 L128 -4 C132 14 132 40 128 68 C120 58 100 58 92 68Z', c), rear: P('M92 140 C86 90 88 20 92 -4 L102 8 L110 -12 L118 8 L128 -4 C132 20 134 90 128 140 Q110 150 92 140Z', c) },
      ponytail: { back: P('M156 52 C214 40 208 126 186 158 C176 134 180 100 156 82Z', c), front: short + `<circle cx="164" cy="62" r="6" fill="${L.accent}" stroke="${INK}" stroke-width="2.5"/>`, rear: nape(138) + P('M98 66 C86 110 94 150 110 176 C126 150 134 110 122 66Z', c) + P('M96 62 h28 v10 h-28Z', L.accent, 2.5) },
      braids: { back: '', front: short + plaits, rear: nape(142) + plaits },
      bun: { back: bun, front: short, rear: nape(136) + bun },
    })[kind] || { back: '', front: short, rear: nape(140) };
  }
  function hatFor(L, rear) {
    const c = L.hatColor, d = shade(c, -.2), gold = '#f2b134';
    return ({
      cap: P('M44 80 C44 22 176 22 176 80 C140 72 80 72 44 80Z', c) + '<circle cx="110" cy="35" r="4" fill="' + INK + '"/>' + (rear ? '' : P('M58 77 C80 68 140 68 162 77 C178 92 42 92 58 77Z', d)),
      beanie: P('M46 72 C46 14 174 14 174 72Z', c) + P('M40 66 H180 V84 Q110 76 40 84Z', d) + puff([[110, 20, 11]], '#fff8ea'),
      grad: P('M60 52 L160 52 L164 78 C140 70 80 70 56 78Z', '#33303f') + P('M110 20 L196 46 L110 70 L24 46Z', '#403c50') + line('M110 45 L178 52 V80', '#f2b134', 3.5) + P('M173 78 h10 l2 14 h-14Z', '#f2b134', 2),
      turban: P(rear ? 'M42 90 C32 12 188 12 178 90 C166 132 54 132 42 90Z' : 'M42 90 C32 12 188 12 178 90 C158 70 132 66 110 54 C88 66 62 70 42 90Z', c) + (rear ? line('M50 76 C80 50 140 50 170 76 M56 56 C88 34 132 34 164 56', d) : line('M110 54 C124 40 146 34 164 44 M110 54 C96 40 74 34 56 44 M58 74 C76 60 94 56 110 54 M162 74 C144 60 126 56 110 54', d)),
      cowboy: P('M66 58 C66 6 92 6 110 18 C128 6 154 6 154 58Z', c) + P('M66 48 H154 V60 H66Z', L.accent, 2.5) + P('M14 48 C40 66 70 60 110 60 C150 60 180 66 206 48 C200 82 150 80 110 80 C70 80 20 82 14 48Z', c),
      wizard: P('M58 62 C84 40 92 6 128 -18 C122 4 142 40 162 62Z', c) + P('M24 64 C60 50 160 50 196 64 C180 84 40 84 24 64Z', c) + `<path d="M108 22 l4 8 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1z" fill="${gold}"/>`,
      crown: P('M58 66 L50 20 L78 40 L110 8 L142 40 L170 20 L162 66 C140 60 80 60 58 66Z', gold) + ['86', '110', '134'].map((x, i) => `<circle cx="${x}" cy="54" r="5" fill="${i === 1 ? c : L.accent}" stroke="${INK}" stroke-width="2"/>`).join(''),
      santa: P('M50 66 C52 14 130 -8 194 64 L166 64Z', '#d8323c') + P('M44 60 H176 Q184 72 176 84 Q110 74 44 84 Q36 72 44 60Z', '#fff8ea') + puff([[190, 66, 12]], '#fff8ea'),
      headband: P('M47 82 C70 64 150 64 173 82 L174 94 C150 76 70 76 46 94Z', c),
      flower: puff([[52, 44, 9], [66, 50, 9], [66, 66, 9], [52, 72, 9], [40, 58, 9]], c) + `<circle cx="55" cy="58" r="8" fill="${gold}" stroke="${INK}" stroke-width="2"/>`,
      party: P('M76 58 L112 -6 L148 58 C130 66 94 66 76 58Z', '#f2b134') + line('M88 38 L128 22 M80 54 L140 42', '#e4572e', 6) + puff([[112, -6, 8]], '#fff8ea'),
    })[L.hat] || '';
  }
  function head(L) {
    const s = L.skin, h = hairFor(L), dark = shade(s, -.22);
    const eye = (x) => L.eyes === 'wink' && x > 110 ? line('M123 108 Q135 96 147 108', INK, 5) : L.eyes === 'dot'
      ? `<g class="pupil"><ellipse cx="${x}" cy="106" rx="6" ry="8" fill="${INK}"/><circle cx="${x + 2}" cy="102" r="2" fill="#fff"/></g>`
      : `<ellipse cx="${x}" cy="106" rx="13" ry="15" fill="#fff" stroke="${INK}" stroke-width="2.5"/><g class="pupil"><circle cx="${x}" cy="107" r="7.5" fill="${L.eyeColor}"/><circle cx="${x}" cy="107" r="4" fill="#1a141d"/><circle cx="${x + 3}" cy="103.5" r="2.2" fill="#fff"/></g>`
        + (L.eyes === 'sparkle' ? `<g class="pupil"><circle cx="${x}" cy="107" r="10.5" fill="${L.eyeColor}"/><circle cx="${x}" cy="107" r="6.5" fill="#1a141d"/><circle cx="${x + 4}" cy="101.5" r="4" fill="#fff"/><circle cx="${x - 4}" cy="112" r="2.2" fill="#fff"/></g>` : '')
        + (L.eyes === 'lashes' ? line(x < 110 ? `M${x - 12} 98 l-8 -6 M${x - 7} 93 l-5 -8 M${x} 91 v-8` : `M${x + 12} 98 l8 -6 M${x + 7} 93 l5 -8 M${x} 91 v-8`, INK, 3) : '')
        + (L.eyes === 'sleepy' ? P(`M${x - 14} 106 C${x - 13} 86 ${x + 13} 86 ${x + 14} 106Z`, shade(s, -.06), 2.5) : '');
    const glasses = {
      round: '<g fill="rgba(255,255,255,.18)" stroke="' + INK + '" stroke-width="3.5"><circle cx="85" cy="106" r="20"/><circle cx="135" cy="106" r="20"/><path d="M105 104 q5 -4 10 0 M65 102 L48 98 M155 102 L172 98" fill="none"/></g>',
      square: '<g fill="rgba(255,255,255,.18)" stroke="' + INK + '" stroke-width="4"><rect x="65" y="89" width="38" height="33" rx="6"/><rect x="117" y="89" width="38" height="33" rx="6"/><path d="M103 102 h14 M65 100 L48 97 M155 100 L172 97" fill="none"/></g>',
      shades: `<g fill="${INK}" stroke="${INK}" stroke-width="3"><path d="M62 92 H106 C106 118 98 124 84 124 C70 124 62 116 62 92Z M114 92 H158 C158 116 150 124 136 124 C122 124 114 118 114 92Z M104 94 h12 M62 95 L47 97 M158 95 L173 97"/></g><path d="M70 98 l14 0 l-8 14z M122 98 l14 0 l-8 14z" fill="#fff" opacity=".22"/>`,
      hearts: [85, 135].map((x) => P(`M${x} 126 C${x - 32} 106 ${x - 18} 84 ${x} 96 C${x + 18} 84 ${x + 32} 106 ${x} 126Z`, '#e23b63')).join('') + line('M104 100 h12 M61 100 L47 98 M159 100 L173 98', INK, 3.5) + line('M75 98 l6 -2 M125 98 l6 -2', '#ffc2d1', 4),
      monocle: '<circle cx="135" cy="106" r="20" fill="rgba(255,255,255,.2)" stroke="#d9a02b" stroke-width="4"/>' + line('M153 114 C166 130 166 150 158 172', '#d9a02b', 2),
    }[L.glasses] || '';
    const beard = { beard: P('M48 112 C50 150 80 168 110 168 C140 168 170 150 172 112 C162 130 142 124 110 124 C78 124 58 130 48 112Z', L.hairColor) + `<ellipse cx="110" cy="144" rx="25" ry="14" fill="${s}"/>`, goatee: P('M94 150 Q110 144 126 150 Q124 174 110 176 Q96 174 94 150Z', L.hairColor, 2.5),
      longbeard: P('M48 112 C50 150 74 164 84 178 Q96 214 110 218 Q124 214 136 178 C146 164 170 150 172 112 C162 130 142 124 110 124 C78 124 58 130 48 112Z', L.hairColor) + `<ellipse cx="110" cy="144" rx="25" ry="14" fill="${s}"/>`,
      stubble: `<path d="M49 116 C54 150 82 163 110 163 C138 163 166 150 171 116 C160 132 142 126 110 126 C78 126 60 132 49 116Z" fill="${L.hairColor}" opacity=".28"/>` }[L.facialHair] || '';
    const tash = L.facialHair === 'moustache' ? P('M110 125 C98 118 86 124 80 134 C92 136 102 135 110 130 C118 135 128 136 140 134 C134 124 122 118 110 125Z', L.hairColor, 2) : L.facialHair === 'handlebar' ? P('M110 126 C98 120 88 130 78 130 C70 130 68 122 74 118 C60 118 62 138 80 138 C94 138 104 132 110 131 C116 132 126 138 140 138 C158 138 160 118 146 118 C152 122 150 130 142 130 C132 130 122 120 110 126Z', L.hairColor, 2) : '';
    const my = ['moustache', 'handlebar'].includes(L.facialHair) ? 6 : 0;
    const phones = L.extra === 'headphones' ? line('M42 100 C36 8 184 8 178 100', INK, 11) + line('M42 100 C36 8 184 8 178 100', L.topColor, 5) + P('M32 88 h14 v36 h-14 q-6 -18 0 -36Z M174 88 h14 q6 18 0 36 h-14Z', L.topColor) : '';
    const ears = `<g fill="${s}" stroke="${INK}" stroke-width="3"><circle cx="46" cy="110" r="11"/><circle cx="174" cy="110" r="11"/></g>` + (L.earrings === 'studs' ? `<g fill="#f2c94c" stroke="${INK}" stroke-width="1.5"><circle cx="42" cy="121" r="3.8"/><circle cx="178" cy="121" r="3.8"/></g>` : L.earrings === 'hoops' ? '<g fill="none" stroke="#d9a02b" stroke-width="3.5"><circle cx="41" cy="128" r="8"/><circle cx="179" cy="128" r="8"/></g>' : '');
    const cheek = { soft: .32, rosy: .62 }[L.cheeks] || 0;
    const mark = {
      freckles: '<g fill="' + dark + '">' + [[64, 122], [71, 127], [78, 121], [142, 121], [149, 127], [156, 122]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2"/>`).join('') + '</g>',
      spot: `<circle cx="136" cy="132" r="2.6" fill="${INK}"/>`, scar: line('M146 70 L158 92 M147 80 l8 -4 M151 88 l8 -4', dark, 3),
      bindi: '<circle cx="110" cy="84" r="4.5" fill="#c81e3a"/>', plaster: `<g transform="rotate(-24 152 128)"><rect x="138" y="122" width="28" height="12" rx="6" fill="#f3cfa4" stroke="${INK}" stroke-width="2"/><rect x="147" y="122" width="10" height="12" fill="#e0b182"/></g>`,
    }[L.marks] || '';
    const nose = { small: line('M106 121 Q110 125 114 121', dark, 3), button: `<circle cx="110" cy="120" r="6" fill="${shade(s, -.1)}" stroke="${dark}" stroke-width="2.5"/>`, wide: line('M99 119 Q99 125 104 123 Q110 128 116 123 Q121 125 121 119', dark, 3), pointy: line('M110 104 L118 122 L108 123', dark, 3) }[L.nose] || '';
    const bw = { thick: 9, thin: 2.5, none: 0 }[L.brows] ?? 5, up = L.brows === 'cheeky' ? 7 : 0;
    const mouth = { grin: P('M88 135 Q110 140 132 135 Q129 157 110 157 Q91 157 88 135Z', '#fff') + line('M90 144 Q110 149 130 144', '#c9c2cf', 1.5), smirk: line('M97 143 Q114 148 128 135', INK, 4), cat: line('M92 137 Q101 148 110 138 Q119 148 128 137', INK, 4), calm: line('M99 142 H121', INK, 4) }[L.mouth] || line('M93 137 Q110 151 127 137', INK, 4);
    const skull = P('M46 98 C46 52 74 36 110 36 C146 36 174 52 174 98 C174 140 146 164 110 164 C74 164 46 140 46 98Z', s);
    return {
      front: `<g class="head-spring">${h.back}${ears}${skull}
        <ellipse cx="68" cy="128" rx="10" ry="6" fill="#ff6f61" opacity="${cheek}"/><ellipse cx="152" cy="128" rx="10" ry="6" fill="#ff6f61" opacity="${cheek}"/>${mark}${beard}
        <g class="brows" stroke="${L.hair === 'bald' ? INK : shade(L.hairColor, -.1)}" stroke-width="${bw}" stroke-linecap="round" fill="none"${bw ? '' : ' visibility="hidden"'}><path class="brow-l" d="M74 85 Q85 79 96 84"/><path class="brow-r" d="M124 ${84 - up} Q135 ${79 - up} 146 ${85 - up}"/></g>
        <g class="eyes-open">${eye(85)}${eye(135)}</g>
        <g class="eyes-happy">${line('M73 109 Q85 93 97 109 M123 109 Q135 93 147 109', INK, 5)}</g>
        ${nose}${tash}
        <g transform="translate(0 ${my})"><g class="mouth-smile">${mouth}</g>
        <g class="mouth-open">${P('M91 135 Q110 138 129 135 Q127 156 110 156 Q93 156 91 135Z', '#7a2430')}<path d="M99 150 Q110 143 121 150 Q116 155 110 155 Q104 155 99 150Z" fill="#f08080"/></g>
        <g class="mouth-hmm">${line('M98 143 Q106 137 113 142 T124 141', INK, 4)}</g></g>
        ${h.front}${hatFor(L)}${phones}${glasses}</g>`,
      rear: `<g class="head-spring">${ears}${skull}${h.rear}${hatFor(L, true)}${phones}</g>`,
    };
  }
  const arm = (cls, x, sleeve, skin, long) => `<g class="${cls}">
    ${line(`M${x} 192 V236`, INK, 21)}<circle cx="${x}" cy="240" r="11" fill="${skin}" stroke="${INK}" stroke-width="3"/>
    ${line(`M${x} 192 V${long ? 230 : 236}`, long ? sleeve : skin, 15)}${long ? '' : line(`M${x} 192 V206`, INK, 21) + line(`M${x} 192 V205`, sleeve, 16)}</g>`;
  const slate = `<rect x="-17" y="-13" width="34" height="26" rx="2.5" fill="#2f4a40" stroke="${INK}" stroke-width="2"/><rect x="-15" y="-11" width="30" height="22" rx="1.5" fill="none" stroke="#c08a4e" stroke-width="3"/><path d="M-8 -3 h14 M-8 3 h9" stroke="#f3f1e7" stroke-width="2" stroke-linecap="round"/>`;

  function body(L, rear, pid) {
    const c = L.topColor, d = shade(c, -.2), t = L.trousers, td = shade(t, -.22), coat = L.outfit === 'labcoat', kurta = L.outfit === 'kurta' || coat, ac = L.accent;
    const fill = coat ? '#fbf9f4' : L.pattern === 'plain' ? c : `url(#${pid})`;
    const shoe = L.shoeStyle === 'boots' ? P('M78 304 Q78 292 84 290 V272 H106 V304Z M142 304 Q142 292 136 290 V272 H114 V304Z', L.shoes) : P('M78 304 Q78 290 92 290 H107 V304Z M142 304 Q142 290 128 290 H113 V304Z', L.shoes) + line('M79 302 H106 M114 302 H141', ac, 2.5);
    const bare = P('M87 240 H105 V292 H87Z M115 240 H133 V292 H115Z', L.skin);
    const legs = { shorts: bare + P('M83 236 H137 L140 266 H113 L110 254 L107 266 H80Z', t), skirt: bare + P('M82 236 H138 L152 274 Q110 282 68 274Z', t) }[L.bottoms] || P('M84 236 H136 L138 292 H114 L110 262 L106 292 H82Z', t);
    const torso = P(kurta ? 'M80 178 Q110 168 140 178 L146 268 H74Z' : 'M80 178 Q110 168 140 178 L141 246 Q110 252 79 246Z', fill);
    let front = '';
    if (L.outfit === 'hoodie') front = P('M90 222 H130 L134 242 H86Z', d, 2.5) + P('M82 178 Q110 200 138 178 Q132 168 110 168 Q88 168 82 178Z', d, 2.5) + line('M103 190 V206 M117 190 V203', '#fff8ea', 2.5);
    if (L.outfit === 'tee') front = line('M94 175 Q110 188 126 175', d, 4) + `<path d="M110 200 l4 9 10 1 -7.500 6.500 2.500 10 -9 -5.500 -9 5.500 2.500 -10 -7.500 -6.500 10 -1z" fill="${shade(c, .55)}"/>`;
    if (L.outfit === 'shirt') front = P('M110 184 L94 172 L88 182 L102 194Z M110 184 L126 172 L132 182 L118 194Z', shade(c, .35), 2.5) + P('M106 186 H114 L118 226 L110 236 L102 226Z', ac, 2.5);
    if (L.outfit === 'kurta') front = line('M110 178 V220', d, 7) + line('M110 184 V216', '#f2b134', 3).replace('/>', ' stroke-dasharray="0.1 9"/>') + line('M94 175 Q110 184 126 175', d, 4) + line('M76 262 H144', '#f2b134', 2.5);
    if (L.outfit === 'jacket') front = P('M98 174 H122 L120 246 H100Z', '#fff8ea', 2.5) + P('M98 173 L88 180 L104 206Z M122 173 L132 180 L116 206Z', d, 2.5);
    if (L.outfit === 'suit') front = P('M94 173 H126 L110 214Z', '#fff', 2.5) + P('M106 178 H114 L116 200 L110 210 L104 200Z', ac, 2) + P('M96 172 L84 180 L90 196 L110 220 L110 214Z M124 172 L136 180 L130 196 L110 220 L110 214Z', d, 2.5) + `<circle cx="110" cy="230" r="2.5" fill="${INK}"/>`;
    if (coat) front = P('M96 172 H124 L110 206Z', c, 2.5) + line('M110 206 V268', INK, 2.5) + P('M96 172 L86 180 L110 212Z M124 172 L134 180 L110 212Z', '#e9e5da', 2.5) + P('M120 214 H134 V228 H120Z', '#e9e5da', 2) + line('M124 210 V220', ac, 3);
    if (L.outfit === 'jersey') front = line('M94 175 Q110 188 126 175', ac, 5) + line('M82 184 L82 242 M138 184 L138 242', ac, 4) + `<text x="110" y="222" text-anchor="middle" font-family="Mukta, sans-serif" font-weight="600" font-size="30" fill="#fff" stroke="${INK}" stroke-width="4" paint-order="stroke">10</text>`;
    if (L.outfit === 'dungarees') front = P('M90 200 H130 V222 H140 V248 H80 V222 H90Z', t, 2.5) + line('M92 202 L86 178 M128 202 L134 178', t, 7) + P('M100 208 H120 V220 H100Z', td, 2) + '<circle cx="93" cy="204" r="3" fill="#f2c94c"/><circle cx="127" cy="204" r="3" fill="#f2c94c"/>';
    if (rear) front = L.outfit === 'dungarees' ? line('M88 178 L128 222 M132 178 L92 222', t, 7) + P('M80 222 H140 V248 H80Z', t, 2.5) : L.outfit === 'jersey' ? `<text x="110" y="226" text-anchor="middle" font-family="Mukta, sans-serif" font-weight="600" font-size="36" fill="#fff" stroke="${INK}" stroke-width="4" paint-order="stroke">10</text>` : L.outfit === 'hoodie' ? P('M84 176 Q110 214 136 176 Q110 168 84 176Z', d, 2.5) : '';
    const scarf = L.extra === 'scarf' ? P('M80 172 Q110 162 140 172 L140 186 Q110 196 80 186Z', ac) + (rear ? '' : P('M122 186 L136 184 L140 222 L124 224Z', ac)) : '';
    const medal = L.extra === 'medal' && !rear ? line('M96 176 L110 208 L124 176', '#2f6fd1', 5) + puff([[110, 214, 11]], '#f2b134') : '';
    const neck = rear ? '' : { bowtie: P('M110 182 L92 172 V192Z M110 182 L128 172 V192Z', ac, 2.5) + `<circle cx="110" cy="182" r="4.5" fill="${ac}" stroke="${INK}" stroke-width="2"/>`, beads: puff([[88, 180, 5], [93, 190, 5], [101, 197, 5], [110, 200, 5.5], [119, 197, 5], [127, 190, 5], [132, 180, 5]], ac), backpack: line('M90 176 V226 M130 176 V226', INK, 10) + line('M90 177 V225 M130 177 V225', ac, 5), cape: line('M84 178 Q110 192 136 178', ac, 6) }[L.extra] || '';
    const behind = rear ? '' : { cape: P('M84 176 L56 256 Q110 268 164 256 L136 176Z', ac) }[L.extra] || '';
    const onBack = !rear ? '' : { cape: P('M80 174 Q110 168 140 174 L156 236 Q110 246 64 236Z', ac) + line('M96 184 L88 234 M124 184 L132 234', shade(ac, -.2), 2.5), backpack: P('M86 180 Q110 170 134 180 V232 Q110 240 86 232Z', ac) + P('M94 206 H126 V228 H94Z', shade(ac, -.2), 2.5) }[L.extra] || '';
    const long = !['tee', 'jersey', 'dungarees'].includes(L.outfit), sl = fill;
    // The back pocket, with the edge of the blackboard peeking out.
    const pocket = rear ? `<g class="pocket-board" transform="translate(125 ${kurta ? 246 : 240}) scale(.8)">${slate}</g>${kurta ? P('M112 246 H140 L141 266 H112Z', d, 2.5) : P('M113 241 H137 V260 L125 265 L113 260Z', td, 2.5)}` : '';
    return `${behind}<g class="legs">${legs}${shoe}</g>${arm('arm-l', 76, sl, L.skin, long)}${rear ? '' : arm('arm-r', 144, sl, L.skin, long)}${torso}${front}${medal}${scarf}${neck}${onBack}${pocket}${rear ? arm('arm-r', 144, sl, L.skin, long) : ''}
      ${rear ? '' : `<g class="arm-r-hold"><g class="held-board" transform="translate(188 224)">${slate}</g>${line('M144 192 Q160 214 176 224', INK, 21)}<circle cx="172" cy="232" r="11" fill="${L.skin}" stroke="${INK}" stroke-width="3"/>${line('M144 192 Q158 212 168 222', long ? sl : L.skin, 15)}${long ? '' : line('M144 192 L149 200', sl, 16)}</g>${readingArms(L, sl, long)}`}`;
  }
  // Reading pose, used in focus sessions: cross-legged with a book.
  const book = (L) => P('M74 218 Q92 209 110 218 Q128 209 146 218 V254 Q128 245 110 254 Q92 245 74 254Z', L.accent) + P('M79 215 Q95 207 110 216 V249 Q95 240 79 248Z M141 215 Q125 207 110 216 V249 Q125 240 141 248Z', '#fffaf0', 2.5) + line('M86 222 Q95 218 103 222 M86 230 Q95 226 103 230 M117 222 Q126 218 134 222 M117 230 Q126 226 134 230', '#c9bfae', 2) + `<g class="page">${P('M110 216 Q125 207 141 215 V248 Q125 240 110 249Z', '#fffaf0', 2)}</g>`;
  const readingArms = (L, sl, long) => `<g class="arms-read">${line('M78 194 Q58 218 76 238 M142 194 Q162 218 144 238', INK, 21)}${line('M78 194 Q58 218 76 238 M142 194 Q162 218 144 238', long ? sl : L.skin, 15)}${long ? '' : line('M78 194 L70 205 M142 194 L150 205', sl, 16)}${book(L)}<circle cx="77" cy="241" r="9" fill="${L.skin}" stroke="${INK}" stroke-width="3"/><circle cx="143" cy="241" r="9" fill="${L.skin}" stroke="${INK}" stroke-width="3"/></g>`;
  const sitting = (L) => { const all = L.bottoms === 'trousers' || !L.bottoms; return `<g class="sit-legs">${P('M56 304 Q52 288 68 287 L86 294 V304Z M164 304 Q168 288 152 287 L134 294 V304Z', L.shoes)}${P('M66 294 Q66 270 96 273 L110 278 L124 273 Q154 270 154 294 Q154 304 138 304 H82 Q66 304 66 294Z', all ? L.trousers : L.skin)}${all ? '' : P('M68 286 Q72 270 96 273 L110 278 L124 273 Q148 270 152 286 Q132 293 110 291 Q88 293 68 286Z', L.trousers, 2.5)}${line('M80 300 Q108 284 140 298', shade(all ? L.trousers : L.skin, -.22), 3)}</g>`; };
  const spring = line('M98 160 L122 164 L98 168 L122 172 L98 176 L122 180', INK, 5) + line('M98 160 L122 164 L98 168 L122 172 L98 176 L122 180', '#cfd3da', 2.5);

  function stand(L, name) {
    const b = L.baseColor, text = esc(name.toUpperCase()), fs = Math.min(17, 150 / Math.max(6, name.length));
    const plate = (y) => `<rect x="68" y="${y}" width="84" height="19" rx="4" fill="#e2b65b" stroke="${INK}" stroke-width="2"/><text x="110" y="${y + 9.5 + fs * .36}" text-anchor="middle" font-family="Mukta, sans-serif" font-weight="600" font-size="${fs}" letter-spacing="1" fill="${INK}">${text}</text>`;
    const art = {
      disc: P('M34 314 V324 A76 13 0 0 0 186 324 V314Z', shade(b, -.2)) + `<ellipse cx="110" cy="312" rx="76" ry="14" fill="${b}" stroke="${INK}" stroke-width="3"/>` + plate(318),
      books: P('M50 298 H168 V311 H50Z', b) + P('M44 311 H176 V324 H44Z', L.accent) + P('M38 324 H180 V337 H38Z', shade(b, .25)) + line('M58 298 V311 M52 311 V324 M46 324 V337', INK, 2.5) + plate(308),
      grass: P('M36 337 Q34 306 60 304 L66 296 L72 304 L82 298 L88 304 H132 L140 296 L146 304 L156 299 L160 304 Q186 306 184 337Z', '#5da24a') + puff([[50, 318, 4], [170, 322, 4]], '#fff') + plate(314),
      cloud: puff([[52, 322, 15], [76, 316, 18], [110, 316, 20], [144, 316, 18], [168, 322, 15]], '#fff') + '<rect x="52" y="312" width="116" height="23" fill="#fff"/>' + plate(314), none: '',
    }[L.base];
    return art ?? P('M46 306 Q46 298 60 298 H160 Q174 298 174 306 L182 330 Q182 337 174 337 H46 Q38 337 38 330Z', b) + line('M52 304 H168', shade(b, .22), 3) + plate(312);
  }
  // A friend who sits on the ground beside him.
  const PETS = {
    cat: P('M196 330 Q216 326 210 306', 'none', 7) + P('M174 337 Q170 312 186 310 Q202 312 200 337Z', '#e9973f') + P('M170 306 L170 288 L179 295 H193 L202 288 V306 Q200 319 186 319 Q172 319 170 306Z', '#e9973f') + `<circle cx="180" cy="304" r="2.4" fill="${INK}"/><circle cx="192" cy="304" r="2.4" fill="${INK}"/>` + line('M182 310 Q184 313 186 310 Q188 313 190 310', INK, 2),
    dog: P('M174 337 Q170 314 187 312 Q204 314 201 337Z', '#b9804d') + P('M172 300 Q172 288 187 288 Q202 288 202 300 Q202 319 187 319 Q172 319 172 300Z', '#d9a670') + P('M174 291 Q162 292 166 312 Q174 310 176 296Z M200 291 Q212 292 208 312 Q200 310 198 296Z', '#8a5a34', 2.5) + `<circle cx="181" cy="302" r="2.4" fill="${INK}"/><circle cx="193" cy="302" r="2.4" fill="${INK}"/><ellipse cx="187" cy="309" rx="4" ry="3" fill="${INK}"/>`,
    duck: P('M168 322 Q176 326 184 320 Q208 316 212 322 Q208 337 188 337 Q170 337 168 322Z', '#f7d04a') + `<circle cx="180" cy="308" r="12" fill="#f7d04a" stroke="${INK}" stroke-width="3"/><circle cx="178" cy="305" r="2.2" fill="${INK}"/>` + P('M169 308 L157 312 L170 315Z', '#ee8130', 2.5),
    cactus: P('M180 322 V298 Q180 290 188 290 Q196 290 196 298 V322Z', '#4d9a5c') + line('M180 312 H172 V304 M196 308 H204 V299', INK, 9) + line('M180 312 H172 V304 M196 308 H204 V299', '#4d9a5c', 4) + P('M173 320 H203 L199 337 H177Z', '#cf6d42') + puff([[188, 289, 4]], '#e88bab'),
    robot: line('M187 292 V284', INK, 3) + `<circle cx="187" cy="283" r="3.5" fill="#d8323c" stroke="${INK}" stroke-width="2"/>` + P('M176 316 H198 V333 H176Z', '#9db4c0') + P('M171 292 H203 V315 H171Z', '#c6d6de') + P('M175 297 H199 V309 H175Z', '#24313a', 2) + '<circle cx="182" cy="303" r="2.6" fill="#7ff0d0"/><circle cx="192" cy="303" r="2.6" fill="#7ff0d0"/>' + line('M180 335 V337 M194 335 V337', INK, 5),
  };
  // His secret form. Type "Deathman".
  function necromancer(L, name) {
    const robe = '#2d2344', lit = '#46366b', trim = '#8a5be0', bone = '#e9e2cf', glow = '#6dff9a';
    const staff = line('M34 304 V74', INK, 10) + line('M34 303 V74', '#6b543e', 5) + `<circle cx="34" cy="50" r="30" fill="${glow}" opacity=".16" class="glow"/>` + P('M16 52 C12 22 56 22 52 52 Q52 60 46 62 V72 H22 V62 Q16 60 16 52Z', bone) + `<circle cx="26" cy="50" r="5" fill="${INK}"/><circle cx="42" cy="50" r="5" fill="${INK}"/><circle cx="26" cy="50" r="2.4" fill="${glow}"/><circle cx="42" cy="50" r="2.4" fill="${glow}"/>` + line('M29 66 V72 M34 65 V72 M39 66 V72', INK, 2);
    const lower = `<g class="robe-stand">${P('M76 236 H144 L166 304 L150 298 L138 306 L124 299 L110 306 L96 299 L82 306 L70 298 L54 304Z', robe)}${line('M110 240 V300', trim, 3)}</g><g class="robe-kneel">${P('M70 262 Q110 248 150 262 Q182 288 174 304 H46 Q40 286 70 262Z', robe)}${P('M112 268 Q150 256 158 304 H106Z', lit)}</g>`;
    const upper = P('M78 178 Q110 166 142 178 L150 264 Q110 274 70 264Z', robe) + line('M110 182 V262', trim, 3) + P('M72 236 Q110 246 148 236 V248 Q110 258 72 248Z', trim, 2.5) + `<circle cx="110" cy="246" r="7" fill="${bone}" stroke="${INK}" stroke-width="2.5"/>`
      + line('M80 194 Q62 212 44 220', INK, 24) + line('M80 194 Q62 212 46 219', lit, 18) + `<circle cx="35" cy="222" r="9" fill="${bone}" stroke="${INK}" stroke-width="3"/>` + line('M141 194 Q158 224 124 222', INK, 24) + line('M141 194 Q158 224 128 222', lit, 18) + `<circle cx="116" cy="221" r="9" fill="${bone}" stroke="${INK}" stroke-width="3"/>`;
    const eye = (x) => `<ellipse cx="${x}" cy="108" rx="17" ry="13" fill="${glow}" opacity=".22"/><path d="M${x - 11} ${x < 110 ? 100 : 108} Q${x} 96 ${x + 11} ${x < 110 ? 108 : 100} Q${x} 124 ${x - 11} ${x < 110 ? 100 : 108}Z" fill="${glow}"/>`;
    const face = P('M30 126 C18 34 74 0 112 -12 C146 0 202 34 190 126 C188 164 160 180 110 182 C60 180 32 164 30 126Z', robe) + P('M54 112 C52 64 82 44 110 44 C138 44 168 64 166 112 C166 146 140 162 110 162 C80 162 54 146 54 112Z', '#130d1e') + line('M46 122 C36 50 82 18 112 8 C140 18 184 50 174 122', trim, 3)
      + `<g class="eyes-open">${eye(85)}${eye(135)}</g><g class="mouth-smile">${line('M94 142 H126 M100 138 V146 M107 138 V146 M114 138 V146 M121 138 V146', bone, 2.5)}</g><g class="mouth-open">${P('M92 137 Q110 133 128 137 Q126 156 110 156 Q94 156 92 137Z', glow, 2)}</g>`;
    return `<svg class="bob-svg necro" viewBox="0 -20 220 360" xmlns="http://www.w3.org/2000/svg" data-view="front"><g class="plinth">${stand({ ...L, base: L.base === 'none' ? 'none' : 'block', baseColor: '#2a2433' }, L.plate || name)}</g>
      <g${L.base === 'none' ? ' transform="translate(0 32)"' : ''}><g class="figure"><g class="front-view">${staff}${lower}<g class="upper">${upper}<g class="bow"><g class="head-spring">${face}</g></g></g></g></g></g></svg>`;
  }
  let count = 0;
  function draw(L, name = 'Bob') {
    const h = head(L), pid = `cloth${++count}`, c = L.topColor, q = shade(c, c === '#3a3a44' ? .3 : -.24);
    const cloth = { stripes: `<pattern id="${pid}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${c}"/><rect y="7" width="14" height="6" fill="${q}"/></pattern>`, dots: `<pattern id="${pid}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${c}"/><circle cx="4" cy="4" r="2.6" fill="${shade(c, .7)}"/><circle cx="11" cy="11" r="2.6" fill="${shade(c, .7)}"/></pattern>`, checks: `<pattern id="${pid}" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="${c}"/><path d="M0 4H16M4 0V16" stroke="${q}" stroke-width="6" opacity=".6"/><path d="M0 12H16M12 0V16" stroke="${shade(c, .6)}" stroke-width="1.500"/></pattern>` }[L.pattern] || '';
    const big = (inner, sx, sy, y) => `<g transform="translate(${110 - 110 * sx} ${y - y * sy}) scale(${sx} ${sy})">${inner}</g>`;
    const view = (rear) => `<g class="upper">${spring}${big(body(L, rear, pid), L.build, 1, 0)}${big(rear ? h.rear : h.front, L.headSize, L.headSize, 172)}</g>${rear ? '' : sitting(L)}`;
    return `<svg class="bob-svg" viewBox="0 -20 220 360" xmlns="http://www.w3.org/2000/svg" data-view="front"><defs>${cloth}</defs>
      <g class="plinth">${stand(L, L.plate || name)}</g>
      <g${L.base === 'none' ? ' transform="translate(0 32)"' : ''}><g class="figure"><g class="front-view">${view(false)}</g><g class="rear-view">${view(true)}</g></g></g>
      <g class="pet">${PETS[L.pet] || ''}</g></svg>`;
  }
  window.BobCharacter = { draw, necromancer, OPTIONS, COLORS };
})();
