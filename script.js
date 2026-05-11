// ─────────────────────────────────────────
//  Bangkok Urban Well-being WebGIS
//  script.js
// ─────────────────────────────────────────

// 1. Map
const map = L.map('map').setView([13.7563, 100.5018], 11);

// 2. Basemaps
const basemaps = {
  light: L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap © CARTO', subdomains: 'abcd'
  }),
  satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    attribution: '© Esri, Maxar'
  }),
  topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenTopoMap', subdomains: 'abc'
  })
};

let currentBasemap = basemaps.satellite;
currentBasemap.addTo(map);

function switchBasemap(name, el) {
  map.removeLayer(currentBasemap);
  currentBasemap = basemaps[name];
  currentBasemap.addTo(map);
  currentBasemap.bringToBack();
  document.querySelectorAll('.bm-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
}

// 3. Layers + raw data
const layers = {};
const searchableFeatures = [];

function toggleLayer(name, show) {
  if (!layers[name]) return;
  show ? layers[name].addTo(map) : map.removeLayer(layers[name]);
}

function switchTab(btn) {
  document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
}

function updateCount(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── About modal ──
function toggleAbout() {
  document.getElementById('about-modal').classList.toggle('open');
  document.getElementById('about-overlay').classList.toggle('open');
}

// ── Search ──
function addToSearch(layerName, features, getLabel) {
  features.forEach(f => {
    const label = getLabel(f);
    if (label) searchableFeatures.push({ label, layerName, feature: f });
  });
}

function searchFeatures(query) {
  const box = document.getElementById('search-results');
  if (!query || query.length < 2) { box.innerHTML = ''; return; }
  const q = query.toLowerCase();
  const results = searchableFeatures
    .filter(i => i.label.toLowerCase().includes(q))
    .slice(0, 8);
  if (!results.length) {
    box.innerHTML = '<div class="search-empty">ไม่พบผลลัพธ์</div>';
    return;
  }
  window._searchResults = results;
  box.innerHTML = results.map((item, i) =>
    `<div class="search-item" onclick="zoomToFeature(${i},'${query.replace(/'/g,"\\'")}')">
      ${item.label}
    </div>`
  ).join('');
}

function zoomToFeature(i, query) {
  const item = window._searchResults[i];
  if (!item || item.feature.geometry.type !== 'Point') return;
  const [lng, lat] = item.feature.geometry.coordinates;
  map.setView([lat, lng], 16);
  layers[item.layerName]?.eachLayer(l => {
    const p = l.feature?.properties;
    const label = p?.name || p?.['name:th'] || '';
    if (label.toLowerCase().includes(query.toLowerCase())) l.openPopup();
  });
  document.getElementById('search-results').innerHTML = '';
  document.getElementById('search-input').value = item.label;
}

// ── สร้าง buffer วงกลม Leaflet จาก point features ──
// (ใช้ L.circle แทน GeoJSON buffer เพราะไม่มี turf.js)
function createBufferLayer(geojsonData, filterFn, radiusM, color) {
  const group = L.featureGroup();
  geojsonData.features
    .filter(filterFn)
    .forEach(f => {
      const [lng, lat] = f.feature?.geometry?.coordinates || f.geometry.coordinates;
      L.circle([lat, lng], {
        radius: radiusM,
        color: color,
        fillColor: color,
        fillOpacity: 0.08,
        weight: 0.8
      }).addTo(group);
    });
  return group;
}

// ─────────────────────────────────────────
// 4. Load Layers
// ─────────────────────────────────────────

// ── Transport ──
fetch('data/mrt_line.geojson').then(r => r.json()).then(data => {
  layers['MRT Line'] = L.geoJSON(data, {
    style: { color: '#ec4899', weight: 2.5, opacity: 0.9 }
  });
});

fetch('data/bts_station.geojson').then(r => r.json()).then(data => {
  updateCount('count-bts', data.features.length);
  addToSearch('BTS Station', data.features, f => f.properties?.name || null);
  layers['BTS Station'] = L.geoJSON(data, {
    pointToLayer: (f, ll) => L.circleMarker(ll, {
      radius: 5, fillColor: '#22c55e', color: '#fff', weight: 1.5, fillOpacity: 1
    }),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(`
        <div class="popup-name">🚈 ${p.name || 'BTS Station'}</div>
        <div class="popup-type">BTS Skytrain</div>
        <div class="popup-row">รหัส: <b>${p.idstation || '-'}</b></div>
        <div class="popup-row">บริเวณ: <b>${p.location || '-'}</b></div>
      `);
    }
  });
});

fetch('data/mrt_station.geojson').then(r => r.json()).then(data => {
  updateCount('count-mrt', data.features.length);
  addToSearch('MRT Station', data.features, f => f.properties?.name || null);
  layers['MRT Station'] = L.geoJSON(data, {
    pointToLayer: (f, ll) => L.circleMarker(ll, {
      radius: 5, fillColor: '#e11d48', color: '#fff', weight: 1.5, fillOpacity: 1
    }),
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindPopup(`
        <div class="popup-name">🚇 ${p.name || 'MRT Station'}</div>
        <div class="popup-type">MRT Blue Line</div>
        <div class="popup-row">บริเวณ: <b>${p.location || '-'}</b></div>
        <div class="popup-row">รหัสสถานี: <b>${p.id_station || '-'}</b></div>
      `);
    }
  });
});

fetch('data/transport_btsstaion_buffer.geojson').then(r => r.json()).then(data => {
  layers['BTS Buffer'] = L.geoJSON(data, {
    style: { color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.12, weight: 0.5 }
  });
  // ถ้า checkbox ติ๊กอยู่แล้ว ให้แสดง layer ทันทีที่โหลดเสร็จ
  if (document.getElementById('toggle-bts-buf')?.checked) layers['BTS Buffer'].addTo(map);
});

fetch('data/transport_mrt_buffer.geojson').then(r => r.json()).then(data => {
  layers['MRT Buffer'] = L.geoJSON(data, {
    style: { color: '#8b5cf6', fillColor: '#8b5cf6', fillOpacity: 0.12, weight: 0.5 }
  });
  if (document.getElementById('toggle-mrt-buf')?.checked) layers['MRT Buffer'].addTo(map);
});

fetch('data/road.geojson').then(r => r.json()).then(data => {
  layers['Road'] = L.geoJSON(data, {
    style: { color: '#f59e0b', weight: 1, opacity: 0.5 }
  });
});

fetch('data/lulc_bkk.geojson').then(r => r.json()).then(data => {
  layers['LULC Bangkok'] = L.geoJSON(data, {
    style: { color: '#111', weight: 0.3, fillColor: '#ef4444', fillOpacity: 0.2 }
  });
});

// ── Food ──
// สีใหม่: โทนส้ม-เหลืองสำหรับตลาด, โทนม่วงสำหรับร้านอาหาร
function foodColor(amenity, shop) {
  if (amenity === 'marketplace')  return '#f97316'; // ส้ม
  if (shop    === 'supermarket')  return '#fb923c'; // ส้มอ่อน
  if (shop    === 'convenience')  return '#fbbf24'; // เหลือง
  if (amenity === 'food_court')   return '#c084fc'; // ม่วงอ่อน
  if (amenity === 'restaurant')   return '#a855f7'; // ม่วง
  return '#f97316';
}

// แบ่งว่าเป็นตลาด หรือ ร้านอาหาร
function isMarket(p) {
  return p.amenity === 'marketplace' || p.shop === 'supermarket' || p.shop === 'convenience';
}
function isRestaurant(p) {
  return p.amenity === 'restaurant' || p.amenity === 'food_court';
}

fetch('data/food_markets.geojson').then(r => r.json()).then(data => {
  // นับ
  let cMarket = 0, cRestaurant = 0;
  data.features.forEach(f => {
    const p = f.properties;
    if (isMarket(p)) cMarket++;
    if (isRestaurant(p)) cRestaurant++;
  });
  updateCount('count-food', data.features.length);
  updateCount('count-market', cMarket);
  updateCount('count-restaurant', cRestaurant);

  // เพิ่ม search (ชื่อไทยก่อน)
  addToSearch('Market', data.features.filter(f => isMarket(f.properties)),
    f => f.properties?.['name:th'] || f.properties?.name || null);
  addToSearch('Restaurant', data.features.filter(f => isRestaurant(f.properties)),
    f => f.properties?.['name:th'] || f.properties?.name || null);

  // popup กลาง
  function makePopup(p) {
    const nameTH = p['name:th'] || p.name || 'แหล่งอาหาร';
    const nameEN = p['name:en'] || (p.name !== nameTH ? p.name : '') || '';
    const type = p.amenity === 'marketplace' ? 'ตลาดสด'
               : p.shop    === 'supermarket' ? 'ซูเปอร์มาร์เก็ต'
               : p.shop    === 'convenience' ? 'ร้านสะดวกซื้อ'
               : p.amenity === 'food_court'  ? 'ฟู้ดคอร์ท'
               : p.amenity === 'restaurant'  ? 'ร้านอาหาร'
               : 'แหล่งอาหาร';
    return `
      <div class="popup-name">🥬 ${nameTH}</div>
      <div class="popup-type">${type}</div>
      ${nameEN && nameEN !== nameTH ? `<div class="popup-row">${nameEN}</div>` : ''}
    `;
  }

  // Layer: ตลาดสด
  const marketData = { ...data, features: data.features.filter(f => isMarket(f.properties)) };
  layers['Market'] = L.geoJSON(marketData, {
    pointToLayer: (f, ll) => L.circleMarker(ll, {
      radius: 6,
      fillColor: foodColor(f.properties.amenity, f.properties.shop),
      color: '#fff', weight: 1.2, fillOpacity: 0.9
    }),
    onEachFeature: (f, l) => l.bindPopup(makePopup(f.properties))
  });

  // Buffer ตลาด 500m
  const marketBufGroup = L.featureGroup();
  marketData.features.forEach(f => {
    const [lng, lat] = f.geometry.coordinates;
    L.circle([lat, lng], {
      radius: 500, color: '#f97316', fillColor: '#f97316', fillOpacity: 0.06, weight: 0.8
    }).addTo(marketBufGroup);
  });
  layers['Market Buffer'] = marketBufGroup;

  // Layer: ร้านอาหาร
  const restData = { ...data, features: data.features.filter(f => isRestaurant(f.properties)) };
  layers['Restaurant'] = L.geoJSON(restData, {
    pointToLayer: (f, ll) => L.circleMarker(ll, {
      radius: 5,
      fillColor: foodColor(f.properties.amenity, f.properties.shop),
      color: '#fff', weight: 1.2, fillOpacity: 0.85
    }),
    onEachFeature: (f, l) => l.bindPopup(makePopup(f.properties))
  });

  // Buffer ร้านอาหาร 300m
  const restBufGroup = L.featureGroup();
  restData.features.forEach(f => {
    const [lng, lat] = f.geometry.coordinates;
    L.circle([lat, lng], {
      radius: 300, color: '#a855f7', fillColor: '#a855f7', fillOpacity: 0.06, weight: 0.8
    }).addTo(restBufGroup);
  });
  layers['Restaurant Buffer'] = restBufGroup;
});

// ── Flood ──
function floodColor(level) {
  return level === 'high' ? '#ef4444' : level === 'medium' ? '#f97316' : '#facc15';
}

fetch('data/flood_risk.geojson').then(r => r.json()).then(data => {
  let high = 0, med = 0, low = 0;
  data.features.forEach(f => {
    const lv = f.properties.risk_level;
    if (lv === 'high') high++;
    else if (lv === 'medium') med++;
    else low++;
  });
  updateCount('count-flood-high', high);
  updateCount('count-flood-med', med);
  updateCount('count-flood-low', low);

  layers['Flood Risk'] = L.geoJSON(data, {
    style: f => ({
      color: floodColor(f.properties.risk_level),
      fillColor: floodColor(f.properties.risk_level),
      fillOpacity: 0.45, weight: 1
    }),
    onEachFeature: (f, l) => {
      const p = f.properties;
      const lv = p.risk_level === 'high' ? 'สูง'
               : p.risk_level === 'medium' ? 'ปานกลาง' : 'ต่ำ';
      l.bindPopup(`
        <div class="popup-name">🌊 ${p.district}</div>
        <div class="popup-row">ความถี่น้ำท่วม: <b>${p.flood_freq}</b></div>
        <div class="popup-row">คะแนนความเสี่ยง: <b>${p.risk_score}/100</b></div>
        <div class="popup-row">สาเหตุ: <b>${p.reason}</b></div>
        <span class="badge badge-${p.risk_level}">ความเสี่ยง${lv}</span>
      `);
      l.on('mouseover', () => l.setStyle({ fillOpacity: 0.65 }));
      l.on('mouseout',  () => l.setStyle({ fillOpacity: 0.45 }));
    }
  });
});