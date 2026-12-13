'use strict';
// İnce çizgili, SF Symbols hissinde ikon seti
window.I = (() => {
  const s = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return {
    wifi: s('<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/>'),
    ethernet: s('<rect x="3" y="7" width="18" height="12" rx="2.5"/><path d="M8 7V4.5h8V7"/><path d="M7.5 11.5v3M10.5 11.5v3M13.5 11.5v3M16.5 11.5v3"/>'),
    virtual: s('<rect x="3" y="4" width="18" height="12" rx="2.5"/><path d="M8 20h8M12 16v4"/>'),
    star: s('<path d="m12 2.8 2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31 6.31 20.3l1.09-6.33-4.6-4.49 6.36-.92z"/>'),
    plus: s('<path d="M12 5v14M5 12h14"/>'),
    minus: s('<path d="M6 12h12"/>'),
    trash: s('<path d="M4 7h16M9.5 7V4.5h5V7M18 7l-.8 12.2a2 2 0 0 1-2 1.8H8.8a2 2 0 0 1-2-1.8L6 7"/>'),
    clock: s('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>'),
    sliders: s('<path d="M4 6h10M18 6h2M4 12h3M11 12h9M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
    tools: s('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>'),
    search: s('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    check: s('<path d="M20 6 9 17l-5-5"/>'),
    x: s('<path d="M18 6 6 18M6 6l12 12"/>'),
    refresh: s('<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 4v5h-5"/>'),
    copy: s('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15h-.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/>'),
    shield: s('<path d="M12 21.5s8-3.8 8-10V5.2L12 2.5 4 5.2v6.3c0 6.2 8 10 8 10z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>'),
    menu: s('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    power: s('<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><path d="M12 2.5v9"/>'),
    layers: s('<path d="m12 3 9 4.8-9 4.8-9-4.8z"/><path d="m3 12.2 9 4.8 9-4.8"/><path d="m3 16.6 9 4.8 9-4.8"/>'),
    undo: s('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    globe: s('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/>'),
    bolt: s('<path d="M13 2.5 4 14h7l-1 7.5L19 10h-7z"/>'),
    more: s('<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>'),
    edit: s('<path d="M12 20h8.5"/><path d="M16.5 3.6a2.1 2.1 0 0 1 3 3L7.2 18.9 3.5 20l1.1-3.7z"/>'),
    download: s('<path d="M12 3.5v12M7 10.5l5 5 5-5M4.5 20.5h15"/>'),
    upload: s('<path d="M12 15.5v-12M7 8.5l5-5 5 5M4.5 20.5h15"/>'),
    home: s('<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9v10.5h13V9"/><path d="M10 19.5v-5h4v5"/>'),
    kit: s('<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7"/><path d="M3 12.5h18"/><path d="M10.5 12.5v2h3v-2"/>'),
    route: s('<circle cx="6" cy="18.5" r="2.2"/><circle cx="18" cy="5.5" r="2.2"/><path d="M8.2 18.5h7.3a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7h7.3"/>'),
    cable: s('<path d="M7 3.5v4M11 3.5v4"/><rect x="5" y="7.5" width="8" height="6" rx="1.5"/><path d="M9 13.5v2.5a4.5 4.5 0 0 0 9 0V5.5"/><path d="M16 3.5h4"/>'),
    port: s('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 15v-4h1.5V9h5v2H16v4z"/>'),
    file: s('<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5"/><path d="M9 12.5h6M9 16h4"/>'),
    terminal: s('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="m7.5 10 3 2.5-3 2.5M12.5 15.5h4"/>'),
    dhcp: s('<rect x="8.5" y="3" width="7" height="5" rx="1.3"/><path d="M12 8v3.5M5 15v-1.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V15"/><rect x="2.5" y="15" width="5" height="5" rx="1.2"/><rect x="9.5" y="15" width="5" height="5" rx="1.2"/><rect x="16.5" y="15" width="5" height="5" rx="1.2"/>'),
    conflict: s('<circle cx="8.5" cy="9" r="3"/><circle cx="15.5" cy="9" r="3"/><path d="M3 19.5a5.5 5.5 0 0 1 9-4.2 5.5 5.5 0 0 1 9 4.2"/>'),
    sun: s('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    finder: s('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/><path d="M10.5 7.5v3l2 1.5"/>'),
    activity: s('<path d="M21.5 12h-4l-3 8.5-5-17-3 8.5h-4"/>'),
    calc: s('<rect x="4.5" y="2.5" width="15" height="19" rx="2.5"/><path d="M8 6.5h8"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01M8.5 18h.01M12 18h3.5"/>'),
    chevron: s('<path d="m9 18 6-6-6-6"/>'),
    chevronDown: s('<path d="m6 9 6 6 6-6"/>'),
    external: s('<path d="M14 3.5h6.5V10M10 14 20.5 3.5M18 13.5v5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>'),
    lock: s('<rect x="4.5" y="10.5" width="15" height="10.5" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    flame: s('<path d="M12 21.5c4 0 7-2.7 7-6.6 0-3.4-2.2-5.6-3.6-7.4-.3 1.8-1.2 3-2.4 3.4.4-3.3-1.3-6.3-4-8.4.2 3-1.8 5.1-3.3 7A7.4 7.4 0 0 0 5 14.9c0 3.9 3 6.6 7 6.6z"/>'),
    keyboard: s('<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M6.5 9.5h.01M10 9.5h.01M14 9.5h.01M17.5 9.5h.01M6.5 12.5h.01M17.5 12.5h.01M10 12.5h4M8 15.5h8"/>'),
    info: s('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.8h.01"/>'),
    alert: s('<path d="M10.3 3.9 2.6 17.3A2 2 0 0 0 4.3 20.3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4.5M12 17h.01"/>'),
    sparkle: s('<path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9z"/>'),
    gauge: s('<path d="M3.5 17a8.5 8.5 0 1 1 17 0"/><path d="m12 17 4.2-5.2"/><circle cx="12" cy="17" r="1.3" fill="currentColor"/>'),
    devices: s('<rect x="2.5" y="5" width="13" height="10" rx="2"/><path d="M5.5 19h7"/><rect x="17" y="8" width="4.5" height="11" rx="1.4"/>'),
    router: s('<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 16.5h.01M10.5 16.5h.01"/><path d="M15 13V9"/><path d="M12.2 6.2a4 4 0 0 1 5.6 0"/><path d="M10.3 4.2a7 7 0 0 1 9.4 0"/>'),
    phone: s('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
    laptop: s('<rect x="4" y="4.5" width="16" height="11" rx="1.8"/><path d="M2 19.5h20"/>'),
    printer: s('<path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8.5" rx="2"/><path d="M7 14h10v6.5H7z"/>'),
    device: s('<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="12" cy="12" r="3"/>'),
    key: s('<circle cx="7.5" cy="15.5" r="4"/><path d="m10.5 12.5 9-9M16.5 6.5 19 9M14 9l2 2"/>'),
    qr: s('<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h3v3h-3zM17.5 17.5h3v3M20.5 14v.01"/>'),
    eye: s('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: s('<path d="M9.9 5.2A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.1 3.9M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>'),
    bell: s('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8z"/><path d="M10.3 20a2 2 0 0 0 3.4 0"/>'),
    traffic: s('<path d="M7 20V9M7 9l-3.5 3.5M7 9l3.5 3.5"/><path d="M17 4v11m0 0-3.5-3.5M17 15l3.5-3.5"/>'),
    apps: s('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'),
    map: s('<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="5.5" r="1.8"/><circle cx="19" cy="5.5" r="1.8"/><circle cx="5" cy="18.5" r="1.8"/><circle cx="19" cy="18.5" r="1.8"/><path d="m6.4 6.8 3.8 3.6M17.6 6.8l-3.8 3.6M6.4 17.2l3.8-3.6M17.6 17.2l-3.8-3.6"/>'),
    list: s('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".9" fill="currentColor"/><circle cx="4.5" cy="12" r=".9" fill="currentColor"/><circle cx="4.5" cy="18" r=".9" fill="currentColor"/>'),
    calendar: s('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>'),
    timeline: s('<path d="M6 3.5v17"/><circle cx="6" cy="7" r="2" fill="var(--card, #fff)"/><circle cx="6" cy="17" r="2" fill="var(--card, #fff)"/><path d="M11 6h9M11 9h5.5M11 16h9M11 19h5.5"/>'),
    update: s('<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5v5h-5"/><path d="M12 8v5l3 2"/>'),
    signal: s('<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>'),
    mini: s('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><rect x="11.5" y="11.5" width="7" height="5.5" rx="1.2" fill="currentColor" fill-opacity=".18"/>'),
    lang: s('<path d="M4 5.5h8M8 4v1.5M10.5 5.5c-.8 3.7-3 6.5-6 8M6 9c1 2 2.6 3.5 4.6 4.4"/><path d="m12.5 20 3.8-9 3.7 9M13.7 17h5.2"/>'),
    cloud: s('<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 10z"/>'),
    computer: s('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>'),
    radar: s('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12 18.4 5.6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
    command: s('<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>'),
    book: s('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 7.5h6M9 11h4"/>'),
    camera: s('<rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="m15.5 10.5 5.2-3a.5.5 0 0 1 .8.4v8.2a.5.5 0 0 1-.8.4l-5.2-3"/><path d="M6 10h.01"/>'),
    server: s('<rect x="4" y="3.5" width="16" height="7" rx="1.8"/><rect x="4" y="13.5" width="16" height="7" rx="1.8"/><path d="M7.5 7h.01M7.5 17h.01M11 7h5.5M11 17h5.5"/>'),
    photo: s('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-4.6-4.6a1 1 0 0 0-1.4 0L6 20.5"/>'),
    logo: '<img src="images/vela.png" alt="" draggable="false">',
  };
})();

// Boş durum çizimleri: tema renkleriyle (CSS değişkenleri) boyanır, hafif hareketlidir
window.ILL = (() => {
  const w = (d) => `<svg viewBox="0 0 180 132" aria-hidden="true" focusable="false">${d}</svg>`;
  const bg = '<circle class="il-bg" cx="90" cy="68" r="58"/><circle class="il-bg2" cx="90" cy="68" r="40"/>';
  return {
    profiles: w(`${bg}
      <g class="il-float">
        <rect class="il-card il-back" x="52" y="20" width="84" height="58" rx="11" transform="rotate(-9 94 49)"/>
        <rect class="il-card il-mid" x="46" y="30" width="88" height="60" rx="11" transform="rotate(5 90 60)"/>
        <rect class="il-card" x="40" y="42" width="98" height="64" rx="12"/>
        <rect class="il-acc-soft" x="51" y="53" width="18" height="18" rx="5.5"/>
        <path class="il-acc-stroke" d="M55.5 62.5a5 5 0 0 1 9 0M57.8 65.6a2 2 0 0 1 4.4 0"/>
        <rect class="il-ln" x="76" y="55" width="42" height="5.5" rx="2.75"/>
        <rect class="il-ln2" x="76" y="64.5" width="26" height="4.5" rx="2.25"/>
        <rect class="il-ln2" x="51" y="81" width="74" height="4.5" rx="2.25"/>
        <rect class="il-ln2" x="51" y="90.5" width="52" height="4.5" rx="2.25"/>
      </g>
      <g class="il-pop"><circle class="il-acc" cx="137" cy="101" r="15"/><path d="M137 94v14M130 101h14" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`),
    history: w(`${bg}
      <g class="il-float">
        <rect class="il-card" x="42" y="24" width="96" height="84" rx="13"/>
        <path class="il-rail" d="M60 42v48"/>
        <circle class="il-acc" cx="60" cy="42" r="5"/><circle class="il-dot" cx="60" cy="66" r="4.5"/><circle class="il-dot" cx="60" cy="90" r="4.5"/>
        <rect class="il-ln" x="72" y="38" width="44" height="5" rx="2.5"/><rect class="il-ln2" x="72" y="47" width="28" height="4" rx="2"/>
        <rect class="il-ln" x="72" y="62" width="36" height="5" rx="2.5"/><rect class="il-ln2" x="72" y="71" width="46" height="4" rx="2"/>
        <rect class="il-ln" x="72" y="86" width="40" height="5" rx="2.5"/>
      </g>
      <g class="il-pop"><circle class="il-acc" cx="136" cy="100" r="15"/><path d="M136 92.5v8l5 3" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g>`),
    radar: w(`${bg}
      <circle class="il-ring" cx="90" cy="68" r="18"/><circle class="il-ring" cx="90" cy="68" r="34"/><circle class="il-ring" cx="90" cy="68" r="50"/>
      <g class="il-sweep"><path d="M90 68V18A50 50 0 0 1 133.3 43Z"/></g>
      <circle class="il-acc" cx="90" cy="68" r="5.5"/>
      <circle class="il-dev d1" cx="118" cy="50" r="5"/><circle class="il-dev d2" cx="62" cy="90" r="4.5"/>
      <circle class="il-dev d3 g" cx="108" cy="102" r="4"/><circle class="il-dev d4 o" cx="60" cy="44" r="4"/>`),
    unplugged: w(`${bg}
      <path class="il-cable" d="M0 76c14 0 18-8 31-8"/>
      <g class="il-plug">
        <rect class="il-card" x="30" y="56" width="36" height="24" rx="7"/>
        <rect class="il-metal" x="66" y="61" width="12" height="4" rx="1.5"/><rect class="il-metal" x="66" y="71" width="12" height="4" rx="1.5"/>
      </g>
      <g class="il-spark"><path d="M89 50l3.5 7M97 47.5l-1.5 8.5M86 86l4.5-6M96 89l-1-7.5"/></g>
      <rect class="il-card" x="104" y="52" width="42" height="32" rx="8"/>
      <rect class="il-hole" x="112" y="61" width="9" height="4.5" rx="1.5"/><rect class="il-hole" x="112" y="71" width="9" height="4.5" rx="1.5"/>
      <circle class="il-led" cx="136" cy="68" r="3.2"/>
      <path class="il-cable" d="M146 68c12 0 16 10 34 10"/>`),
  };
})();

// Profil ikonları: iOS Kestirmeler tarzı renkli karolar üzerinde beyaz çizgi simgeler.
// Yalnızca ağ profilleriyle ilgili yerler, cihazlar ve kavramlar.
window.PI = (() => {
  const P = (t, g, d) => ({ t, g, d });
  const list = {
    // Yerler
    home: P('Ev', 'place', '<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9v10.5h13V9"/><path d="M10 19.5v-5h4v5"/>'),
    office: P('Ofis', 'place', '<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M9 7.5h1.5M13.5 7.5H15M9 11h1.5M13.5 11H15M9 14.5h1.5M13.5 14.5H15M10.5 20.5V18h3v2.5"/>'),
    briefcase: P('İş', 'place', '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5"/><path d="M3.5 12.5h17"/><path d="M11 12.5V14h2v-1.5"/>'),
    cafe: P('Kafe', 'place', '<path d="M5 9.5h11V14a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H15.6"/><path d="M8.5 3.5c-.6.8-.6 1.7 0 2.5M12 3.5c-.6.8-.6 1.7 0 2.5"/>'),
    hotel: P('Otel', 'place', '<path d="M3.5 18.5v-12M3.5 14.5h17v4M20.5 14.5V12A2.5 2.5 0 0 0 18 9.5h-7v5"/><circle cx="7.5" cy="11" r="1.8"/>'),
    school: P('Okul', 'place', '<path d="M2.5 9.5 12 5l9.5 4.5L12 14z"/><path d="M6.5 11.5v4c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4"/><path d="M21.5 9.5v5"/>'),
    library: P('Kütüphane', 'place', '<path d="M4.5 18V5.5a2 2 0 0 1 2-2h13v14h-13a2 2 0 0 0-2 2v0a2 2 0 0 0 2 2h13v-4"/><path d="M9 7.5h6"/>'),
    factory: P('Fabrika', 'place', '<path d="M3.5 20.5V11l5 3v-3l5 3v-3l5 3V4.5h2v16z"/><path d="M7.5 17.5H9M11.5 17.5H13M15.5 17.5H17"/>'),
    store: P('Mağaza', 'place', '<path d="M4 9.5 5.5 4.5h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 11.5v8h13v-8"/><path d="M10 19.5v-4h4v4"/>'),
    clinic: P('Hastane', 'place', '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'),
    airplane: P('Seyahat', 'place', '<path d="M12 2.5c.9 0 1.5.9 1.5 2v4.8l7 4.2v2l-7-2.2v4.2l2.2 1.6v1.6L12 19.8l-3.7.9v-1.6l2.2-1.6v-4.2l-7 2.2v-2l7-4.2V4.5c0-1.1.6-2 1.5-2z"/>'),
    car: P('Araç', 'place', '<path d="M5 16.5v2M19 16.5v2"/><path d="M3.5 16.5v-4l2-5.5A1.5 1.5 0 0 1 6.9 6h10.2a1.5 1.5 0 0 1 1.4 1l2 5.5v4z"/><path d="M3.5 12.5h17"/><path d="M7 14.6h.01M17 14.6h.01"/>'),
    // Cihazlar
    router: P('Modem', 'device', '<rect x="3" y="13.5" width="18" height="6" rx="2"/><path d="M7 16.5h.01M10 16.5h.01"/><path d="M16.5 13.5v-4"/><path d="M13.6 7.4a4 4 0 0 1 5.8 0M11.6 5.2a7 7 0 0 1 9.8 0"/>'),
    server: P('Sunucu', 'device', '<rect x="4" y="3.5" width="16" height="7" rx="1.8"/><rect x="4" y="13.5" width="16" height="7" rx="1.8"/><path d="M7.5 7h.01M7.5 17h.01M11 7h5.5M11 17h5.5"/>'),
    laptop: P('Dizüstü', 'device', '<rect x="5" y="4.5" width="14" height="10" rx="1.5"/><path d="M3 19h18l-2-4.5H5z"/>'),
    desktop: P('Bilgisayar', 'device', '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>'),
    phone: P('Telefon', 'device', '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>'),
    hotspot: P('Erişim noktası', 'device', '<circle cx="12" cy="12" r="1.8"/><path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'),
    printer: P('Yazıcı', 'device', '<path d="M7 8.5v-5h10v5"/><rect x="3.5" y="8.5" width="17" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/><path d="M17 11.5h.01"/>'),
    camera: P('Kamera', 'device', '<rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="m15.5 10.5 5.2-3a.5.5 0 0 1 .8.4v8.2a.5.5 0 0 1-.8.4l-5.2-3"/><path d="M6 10h.01"/>'),
    gamepad: P('Oyun', 'device', '<path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.4l-.7 3.4a2.2 2.2 0 0 1-3.8 1L15.2 16H8.8l-1.7 1.8a2.2 2.2 0 0 1-3.8-1l-.7-3.4A4.5 4.5 0 0 1 7 8z"/><path d="M8 10.8v3.4M6.3 12.5h3.4"/><path d="M15.5 11.6h.01M17.5 13.4h.01"/>'),
    tv: P('Akıllı TV', 'device', '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8"/><path d="M9 3l3 3 3-3"/>'),
    ethernet: P('Kablolu', 'device', '<path d="M6.5 4.5h11A1.5 1.5 0 0 1 19 6v8.5a1.5 1.5 0 0 1-1.5 1.5H16v3H8v-3H6.5A1.5 1.5 0 0 1 5 14.5V6a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M9 8.5V11M11 8.5V11M13 8.5V11M15 8.5V11"/>'),
    wifi: P('Wi-Fi', 'device', '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.5 12.5a9.5 9.5 0 0 1 13 0"/><path d="M8.7 15.8a5 5 0 0 1 6.6 0"/><path d="M12 19.2h.01"/>'),
    // Ağ ve diğer
    globe: P('Otomatik', 'misc', '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z"/>'),
    pin: P('Sabit IP', 'misc', '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    shield: P('Güvenli', 'misc', '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>'),
    lock: P('VPN', 'misc', '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5v-3a4 4 0 0 1 8 0v3"/><path d="M12 14.5V17"/>'),
    cloud: P('Bulut', 'misc', '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 10z"/>'),
    link: P('Bağlantı', 'misc', '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
    lab: P('Laboratuvar', 'misc', '<path d="M9.5 3.5h5M10.5 3.5V9L5 18.5a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2L13.5 9V3.5"/><path d="M7.5 14.5h9"/>'),
    tool: P('Kurulum', 'misc', '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>'),
    bolt: P('Hızlı', 'misc', '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12z"/>'),
    user: P('Kişisel', 'misc', '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
    users: P('Misafir', 'misc', '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M18 14.3a6.5 6.5 0 0 1 3.5 5.7"/>'),
    moon: P('Gece', 'misc', '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'),
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(list[k] || list.globe).d}</svg>`;
  const groups = [['place', 'Yerler'], ['device', 'Cihazlar'], ['misc', 'Ağ ve diğer']];
  // Eski emoji simgelerinden geçiş
  const fromEmoji = { '🏢': 'office', '🏠': 'home', '💼': 'briefcase', '🧪': 'lab', '🖥️': 'desktop', '🖥': 'desktop', '📡': 'router', '🎮': 'gamepad', '☕': 'cafe', '🏭': 'factory', '🔧': 'tool', '🛰️': 'globe', '🌐': 'globe', '🔒': 'lock', '🚀': 'bolt', '📶': 'wifi', '🧭': 'globe', '🏫': 'school', '🏨': 'hotel' };
  // Profil adından simge tahmini (kullanıcı kendisi seçmediyse). Türkçe harflerde  çalışmaz: Unicode sınırı
  const W = (x) => new RegExp('(?<![\\p{L}\\d])(?:' + x + ')(?![\\p{L}\\d])', 'iu');
  const guess = [
    [W('ev|evde|evim|home|salon'), 'home'], [/ofis|office|büro|buro/i, 'office'], [W('iş|is|work|şirket|sirket'), 'briefcase'],
    [/kafe|cafe|kahve|coffee|starbucks/i, 'cafe'], [/otel|hotel|pansiyon/i, 'hotel'], [/okul|school|üniversite|universite|kampüs|kampus|fakülte/i, 'school'],
    [/kütüphane|kutuphane|library/i, 'library'], [/fabrika|factory|üretim/i, 'factory'], [/mağaza|magaza|dükkan|dukkan|store|shop/i, 'store'],
    [/hastane|klinik|clinic|hospital/i, 'clinic'], [/havaliman|uçak|ucak|airport|seyahat|travel/i, 'airplane'], [W('araba|araç|arac|car'), 'car'],
    [/modem|router|ağ geçidi|gateway/i, 'router'], [W('sunucu|server|nas'), 'server'], [/yazıcı|yazici|printer/i, 'printer'],
    [/kamera|camera|nvr|dvr/i, 'camera'], [/oyun|game|ps5|ps4|xbox|playstation|steam/i, 'gamepad'], [W('tv|televizyon'), 'tv'],
    [/telefon|phone|hotspot|paylaşım/i, 'phone'], [/vpn/i, 'lock'], [/dhcp|otomatik|auto/i, 'globe'], [/lab|test/i, 'lab'],
    [/kurulum|setup|servis|teknik/i, 'tool'], [/misafir|guest/i, 'users'], [/gece|night/i, 'moon'], [W('kablo|kablolu|ethernet|lan'), 'ethernet'],
  ];
  const guessFor = (name, mode) => { const n = String(name || '').replace(/İ/g, 'i').replace(/I/g, 'ı'); for (const [re, k] of guess) if (re.test(n) || re.test(name || '')) return k; return mode === 'dhcp' ? 'globe' : 'pin'; };
  const of = (p) => (p && list[p.icon] ? p.icon : p && fromEmoji[p.emoji] ? fromEmoji[p.emoji] : guessFor(p && p.name, p && p.mode));
  return { list, svg, groups, fromEmoji, guessFor, of };
})();
